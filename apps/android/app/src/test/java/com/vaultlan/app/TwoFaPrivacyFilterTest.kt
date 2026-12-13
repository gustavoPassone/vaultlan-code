package com.vaultlan.app

import com.vaultlan.app.security.TwoFaPrivacyFilter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TwoFaPrivacyFilterTest {
    @Test fun codesStayOnPhone() {
        val samples = listOf(
            "Código de acesso: 842190", "Seu código de verificação é 192-817", "Token 4882",
            "PIN temporário 88776655", "SENHA TEMPORÁRIA 848 993", "Autenticação: 72891",
            "Your verification code is 777612", "Security code 4019", "Use passcode 819 234",
            "Confirm account using 1234", "Login code: 908711", "OTP 11223344",
            "Tu código es 9043", "Verificación: 119-321", "Clave: 102938",
            "Autenticación 4421", "2FA: 123456",
        )
        samples.forEach { assertTrue(it, TwoFaPrivacyFilter.isPrivate("", it)) }
        assertTrue(TwoFaPrivacyFilter.isPrivate("Código de acesso", "Sua transferência de R$ 2000: use 492732"))
        assertEquals("842190", TwoFaPrivacyFilter.extractCode("", "Código de acesso: 842190"))
        assertEquals("192817", TwoFaPrivacyFilter.extractCode("", "Seu código de verificação é 192-817"))
        assertEquals("848993", TwoFaPrivacyFilter.extractCode("", "SENHA TEMPORÁRIA 848 993"))
        assertEquals("492732", TwoFaPrivacyFilter.extractCode("Código de acesso", "Sua transferência de R$ 2000: use 492732"))
    }

    @Test fun ordinaryNoticesRemainVisible() {
        val samples = listOf(
            "Entrega CEP 12345-678", "Código postal 12345-678", "PIX recebido: R$ 2000",
            "Verificação de pagamento: R$ 1234,50", "Confirm payment of \$5034",
            "Confirm booking: € 9812", "Confirme a data 12/09/2026", "Confirm appointment on 2026-09-12",
            "Verificação: ligue +55 1198765-4321", "Confirm call (11) 98765-4321", "Pedido 987123",
            "Estamos aguardando o código", "Report 2FA statistics", "Confirm tracking ZX11223344A",
            "Security verification ID 12345678901",
        )
        samples.forEach {
            assertFalse(it, TwoFaPrivacyFilter.isPrivate("", it))
            assertNull(it, TwoFaPrivacyFilter.extractCode("", it))
        }
    }
}
