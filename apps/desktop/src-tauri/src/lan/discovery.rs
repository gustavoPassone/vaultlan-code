use std::{
    collections::HashMap,
    net::{IpAddr, Ipv4Addr},
    sync::Arc,
    time::Duration,
};

use if_addrs::IfAddr;
use mdns_sd::{ServiceDaemon, ServiceInfo};
use tokio::{
    sync::Notify,
    time::{MissedTickBehavior, interval, timeout},
};

use super::server::{Endpoint, Lan};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Interface {
    pub address: Ipv4Addr,
    mask: Ipv4Addr,
}

impl Interface {
    pub fn contains(&self, remote: Ipv4Addr) -> bool {
        let mask = u32::from(self.mask);
        let network = u32::from(self.address) & mask;
        let host = u32::from(remote);
        host & mask == network
            && !remote.is_loopback()
            && !remote.is_link_local()
            && !remote.is_multicast()
            && (mask.count_ones() >= 31 || (host != network && host != (network | !mask)))
    }
}

async fn interfaces() -> Vec<Interface> {
    tokio::task::spawn_blocking(|| {
        let mut physical = Vec::new();
        let mut virtual_adapters = Vec::new();
        for interface in if_addrs::get_if_addrs().unwrap_or_default() {
            let IfAddr::V4(address) = interface.addr else {
                continue;
            };
            if address.ip.is_loopback()
                || address.ip.is_link_local()
                || address.ip.is_unspecified()
                || address.ip.is_multicast()
                || address.netmask.is_unspecified()
            {
                continue;
            }
            let name = interface.name.to_ascii_lowercase();
            let is_virtual = [
                "virtual",
                "vmware",
                "vbox",
                "hyper-v",
                "vethernet",
                "docker",
                "wireguard",
                "tailscale",
                "tun",
                "tap",
            ]
            .iter()
            .any(|candidate| name.contains(candidate));
            let collection = if is_virtual {
                &mut virtual_adapters
            } else {
                &mut physical
            };
            collection.push(Interface {
                address: address.ip,
                mask: address.netmask,
            });
        }
        let mut selected = if physical.is_empty() {
            virtual_adapters
        } else {
            physical
        };
        selected.sort_by_key(|interface| (interface.address, interface.mask));
        selected.dedup();
        selected
    })
    .await
    .unwrap_or_default()
}

pub async fn advertise(lan: Arc<Lan>, endpoint: Endpoint, resume: Arc<Notify>) {
    let daemon = ServiceDaemon::new().ok();
    if daemon.is_none() {
        eprintln!(r#"{{"level":"warn","event":"lan_mdns_unavailable"}}"#);
    }
    let mut advertised: Option<String> = None;
    let mut previous = None;
    let mut ticks = interval(Duration::from_secs(10));
    ticks.set_missed_tick_behavior(MissedTickBehavior::Skip);
    loop {
        let resumed = tokio::select! {
            _ = ticks.tick() => false,
            _ = resume.notified() => true,
        };
        let current = interfaces().await;
        if !resumed
            && previous.as_ref() == Some(&current)
            && (advertised.is_some() || current.is_empty() || daemon.is_none())
        {
            continue;
        }
        lan.set_interfaces(current.clone()).await;
        if let Some(daemon) = &daemon {
            if let Some(name) = advertised.take()
                && let Ok(events) = daemon.unregister(&name)
            {
                let _ = timeout(Duration::from_secs(1), events.recv_async()).await;
            }
            if !current.is_empty() {
                let addresses: Vec<_> = current
                    .iter()
                    .map(|item| IpAddr::V4(item.address))
                    .collect();
                let props = HashMap::from([
                    ("ver".to_owned(), "1".to_owned()),
                    ("id".to_owned(), endpoint.id.to_string()),
                    ("name".to_owned(), endpoint.name.clone()),
                    ("fp".to_owned(), hex::encode(&endpoint.fingerprint[..8])),
                ]);
                let service = ServiceInfo::new(
                    "_vaultlan._tcp.local.",
                    &format!("VaultLAN-{}", endpoint.id.simple()),
                    &format!("vaultlan-{}.local.", endpoint.id.simple()),
                    addresses.as_slice(),
                    endpoint.port,
                    props,
                );
                if let Ok(service) = service {
                    let name = service.get_fullname().to_owned();
                    if daemon.register(service).is_ok() {
                        advertised = Some(name);
                    }
                }
            }
        }
        previous = Some(current);
    }
}
