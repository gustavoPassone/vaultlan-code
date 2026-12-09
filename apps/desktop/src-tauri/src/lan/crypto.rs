use std::sync::Arc;

use hkdf::Hkdf;
use rcgen::{
    CertificateParams, DistinguishedName, DnType, ExtendedKeyUsagePurpose, KeyPair,
    KeyUsagePurpose, PKCS_ECDSA_P256_SHA256,
};
use rustls::{
    CertificateError, DigitallySignedStruct, DistinguishedName as TlsName, Error as TlsError,
    ServerConfig, SignatureScheme,
    client::danger::HandshakeSignatureValid,
    crypto::{WebPkiSupportedAlgorithms, ring, verify_tls13_signature},
    pki_types::{CertificateDer, PrivateKeyDer, PrivatePkcs8KeyDer, UnixTime},
    server::danger::{ClientCertVerified, ClientCertVerifier},
};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use time::{Duration, OffsetDateTime};
use uuid::Uuid;
use x509_parser::prelude::parse_x509_certificate;

use super::storage::Failure;

#[derive(Deserialize, Serialize)]
pub struct Identity {
    pub id: Uuid,
    pub certificate: Vec<u8>,
    private_key: Vec<u8>,
}

impl Identity {
    pub fn generate() -> Result<Self, Failure> {
        let id = Uuid::new_v4();
        let key = KeyPair::generate_for(&PKCS_ECDSA_P256_SHA256)?;
        let mut subject = DistinguishedName::new();
        subject.push(DnType::CommonName, id.to_string());
        let now = OffsetDateTime::now_utc();
        let mut params = CertificateParams::new(vec!["vaultlan.local".into()])?;
        params.distinguished_name = subject;
        params.not_before = now - Duration::minutes(5);
        let year = now.year() + 10;
        params.not_after = now
            .replace_year(year)
            .or_else(|_| now.replace_day(28)?.replace_year(year))?;
        params.key_usages.push(KeyUsagePurpose::DigitalSignature);
        params
            .extended_key_usages
            .push(ExtendedKeyUsagePurpose::ServerAuth);
        let certificate = params.self_signed(&key)?.der().to_vec();
        Ok(Self {
            id,
            certificate,
            private_key: key.serialize_der(),
        })
    }

    pub fn fingerprint(&self) -> [u8; 32] {
        fingerprint(&self.certificate)
    }

    pub fn tls(&self) -> Result<ServerConfig, TlsError> {
        #[allow(
            deprecated,
            reason = "The VaultLAN v1 contract uses conventional TLS 1.3 and P-256"
        )]
        let provider = Arc::new(ring::default_provider());
        let verifier = CertificateIdentity {
            algorithms: provider.signature_verification_algorithms,
        };
        let mut config = ServerConfig::builder_with_provider(provider)
            .with_protocol_versions(&[&rustls::version::TLS13])?
            .with_client_cert_verifier(Arc::new(verifier))
            .with_single_cert(
                vec![CertificateDer::from(self.certificate.clone())],
                PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(self.private_key.clone())),
            )?;
        config.send_tls13_tickets = 0;
        Ok(config)
    }
}

pub fn fingerprint(der: &[u8]) -> [u8; 32] {
    Sha256::digest(der).into()
}

pub fn random<const N: usize>() -> Result<[u8; N], getrandom::Error> {
    let mut values = [0; N];
    getrandom::fill(&mut values)?;
    Ok(values)
}

pub fn pin() -> Result<String, getrandom::Error> {
    loop {
        let candidate = u32::from_be_bytes(random()?);
        if candidate < 4_294_000_000 {
            return Ok(format!("{:06}", candidate % 1_000_000));
        }
    }
}

pub fn sas(credential: &[u8], desktop: &[u8; 32], android: &[u8; 32]) -> Option<String> {
    let mut info = [0; 64];
    info[..32].copy_from_slice(desktop);
    info[32..].copy_from_slice(android);
    let mut output = [0; 4];
    Hkdf::<Sha256>::new(None, credential)
        .expand(&info, &mut output)
        .ok()?;
    let number = u32::from_be_bytes(output) % 1_000_000;
    Some(format!("{:03}-{:03}", number / 1_000, number % 1_000))
}

#[derive(Debug)]
struct CertificateIdentity {
    algorithms: WebPkiSupportedAlgorithms,
}

impl ClientCertVerifier for CertificateIdentity {
    fn root_hint_subjects(&self) -> &[TlsName] {
        &[]
    }

    fn verify_client_cert(
        &self,
        end: &CertificateDer<'_>,
        intermediates: &[CertificateDer<'_>],
        now: UnixTime,
    ) -> Result<ClientCertVerified, TlsError> {
        let invalid = || TlsError::InvalidCertificate(CertificateError::BadEncoding);
        let (remaining, cert) = parse_x509_certificate(end.as_ref()).map_err(|_| invalid())?;
        let curve = cert
            .public_key()
            .algorithm
            .parameters
            .as_ref()
            .and_then(|p| p.as_oid().ok());
        if !remaining.is_empty()
            || !intermediates.is_empty()
            || cert.subject() != cert.issuer()
            || curve.is_none_or(|oid| oid.to_id_string() != "1.2.840.10045.3.1.7")
            || cert.signature_algorithm.algorithm.to_id_string() != "1.2.840.10045.4.3.2"
        {
            return Err(invalid());
        }
        let time = i64::try_from(now.as_secs()).map_err(|_| invalid())?;
        if cert.validity().not_before.timestamp() > time {
            return Err(TlsError::InvalidCertificate(CertificateError::NotValidYet));
        }
        if cert.validity().not_after.timestamp() < time {
            return Err(TlsError::InvalidCertificate(CertificateError::Expired));
        }
        cert.verify_signature(None)
            .map_err(|_| TlsError::InvalidCertificate(CertificateError::BadSignature))?;
        Ok(ClientCertVerified::assertion())
    }

    fn verify_tls12_signature(
        &self,
        _message: &[u8],
        _cert: &CertificateDer<'_>,
        _signature: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, TlsError> {
        Err(TlsError::InvalidCertificate(CertificateError::BadSignature))
    }

    fn verify_tls13_signature(
        &self,
        message: &[u8],
        cert: &CertificateDer<'_>,
        signature: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, TlsError> {
        verify_tls13_signature(message, cert, signature, &self.algorithms)
    }

    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        vec![SignatureScheme::ECDSA_NISTP256_SHA256]
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn tls13_requires_a_certificate_and_exposes_its_fingerprint()
    -> Result<(), Box<dyn std::error::Error>> {
        use rustls::{ClientConfig, RootCertStore, pki_types::ServerName};
        use tokio::net::{TcpListener, TcpStream};
        use tokio::time::timeout;
        use tokio_rustls::{TlsAcceptor, TlsConnector};

        let server = Identity::generate()?;
        let client = Identity::generate()?;
        let server_config = Arc::new(server.tls()?);
        for present_certificate in [false, true] {
            let mut roots = RootCertStore::empty();
            roots.add(CertificateDer::from(server.certificate.clone()))?;
            #[allow(deprecated, reason = "Use the same provider as VaultLAN v1")]
            let provider = Arc::new(ring::default_provider());
            let config = ClientConfig::builder_with_provider(provider)
                .with_protocol_versions(&[&rustls::version::TLS13])?
                .with_root_certificates(roots);
            let config = if present_certificate {
                config.with_client_auth_cert(
                    vec![CertificateDer::from(client.certificate.clone())],
                    PrivateKeyDer::Pkcs8(PrivatePkcs8KeyDer::from(client.private_key.clone())),
                )?
            } else {
                config.with_no_client_auth()
            };
            let listener = TcpListener::bind("127.0.0.1:0").await?;
            let address = listener.local_addr()?;
            let acceptor = TlsAcceptor::from(server_config.clone());
            let connector = TlsConnector::from(Arc::new(config));
            let server_handshake = async {
                let (socket, _) = listener.accept().await?;
                acceptor.accept(socket).await
            };
            let client_handshake = async {
                let tcp = TcpStream::connect(address).await?;
                connector
                    .connect(
                        ServerName::from(
                            rustls::pki_types::DnsName::try_from("vaultlan.local")
                                .map_err(std::io::Error::other)?,
                        ),
                        tcp,
                    )
                    .await
            };
            let (server_tls, client_tls) = timeout(std::time::Duration::from_secs(5), async {
                tokio::join!(server_handshake, client_handshake)
            })
            .await?;
            if present_certificate {
                let server_tls = server_tls?;
                let _client_tls = client_tls?;
                let (_, connection) = server_tls.get_ref();
                assert_eq!(
                    connection.protocol_version(),
                    Some(rustls::ProtocolVersion::TLSv1_3)
                );
                let certificate = connection
                    .peer_certificates()
                    .and_then(|chain| chain.first())
                    .ok_or("missing certificate")?;
                assert_eq!(fingerprint(certificate.as_ref()), client.fingerprint());
            } else {
                assert!(server_tls.is_err());
            }
        }
        Ok(())
    }

    #[test]
    fn shared_sas_vector() {
        let token: Vec<_> = (0..32).collect();
        assert_eq!(
            sas(&token, &[0x11; 32], &[0x22; 32]).as_deref(),
            Some("713-515")
        );
        assert_ne!(
            sas(&token, &[0x22; 32], &[0x11; 32]),
            sas(&token, &[0x11; 32], &[0x22; 32])
        );
    }
}
