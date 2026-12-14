package com.vaultlan.app

import com.vaultlan.app.network.NotificationClassifier
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class NotificationClassifierTest {
    @Test
    fun separatesDifferentContactsAndGroupsEvenWithSameKey() {
        val valentina = NotificationClassifier.buildConversationKey(
            notifKey = "0|com.whatsapp|1|chat|10200",
            title = "Valentina",
            body = "Oi",
            isMessaging = true,
        )
        val davi = NotificationClassifier.buildConversationKey(
            notifKey = "0|com.whatsapp|1|chat|10200",
            title = "DAVI",
            body = "mando sim",
            isMessaging = true,
        )
        assertNotEquals(valentina, davi)

        val daviWithUnread = NotificationClassifier.buildConversationKey(
            notifKey = "0|com.whatsapp|1|chat|10200",
            title = "DAVI (3 mensagens)",
            body = "chego ja",
            isMessaging = true,
        )
        assertEquals(davi, daviWithUnread)
    }

    @Test
    fun preservesDescriptiveGroupParenthesesAndSeparatesGroups() {
        val tecnoArt = NotificationClassifier.buildConversationKey(
            notifKey = "0|org.telegram.messenger|42|group1|10201",
            title = "TecnoArt (Promoções de Hardware)",
            body = "RTX em oferta",
            isMessaging = true,
        )
        val tecnoArtWithCount = NotificationClassifier.buildConversationKey(
            notifKey = "0|org.telegram.messenger|42|group1|10201",
            title = "TecnoArt (Promoções de Hardware) (18 mensagens)",
            body = "SSD NVMe",
            isMessaging = true,
        )
        val otherGroup = NotificationClassifier.buildConversationKey(
            notifKey = "0|org.telegram.messenger|43|group2|10201",
            title = "Ofertas Diárias",
            body = "Cupom ativo",
            isMessaging = true,
        )
        assertEquals(tecnoArt, tecnoArtWithCount)
        assertNotEquals(tecnoArt, otherGroup)
    }

    @Test
    fun keepsDistinctGeneralAlertsFromSameAppSeparate() {
        val promo1 = NotificationClassifier.buildConversationKey(
            notifKey = "0|com.mercadolibre|100|promo|10202",
            title = "Mercado Livre",
            body = "Seu pedido saiu para entrega",
            isMessaging = false,
        )
        val promo2 = NotificationClassifier.buildConversationKey(
            notifKey = "0|com.mercadolibre|100|promo|10202",
            title = "Mercado Livre",
            body = "Cupom de 20% liberado hoje",
            isMessaging = false,
        )
        assertNotEquals(promo1, promo2)

        val duplicatePromo1 = NotificationClassifier.buildConversationKey(
            notifKey = "0|com.mercadolibre|100|promo|10202",
            title = "Mercado Livre",
            body = "Seu pedido saiu para entrega",
            isMessaging = false,
        )
        assertEquals(promo1, duplicatePromo1)
    }

    @Test
    fun detectsMessagingVsGeneralAppsAccurately() {
        assertTrue(NotificationClassifier.isMessagingNotification("com.whatsapp", false, false, null))
        assertTrue(NotificationClassifier.isMessagingNotification("org.telegram.messenger", false, false, null))
        assertTrue(NotificationClassifier.isMessagingNotification("com.custom.chat", true, false, null))
        assertTrue(NotificationClassifier.isMessagingNotification("com.instagram.android", false, true, null))
        assertTrue(NotificationClassifier.isMessagingNotification("com.custom.sms", false, false, "msg"))
        assertFalse(NotificationClassifier.isMessagingNotification("com.google.android.youtube", false, false, "social"))
        assertFalse(NotificationClassifier.isMessagingNotification("com.mercadolibre", false, false, "promo"))
        assertFalse(NotificationClassifier.isMessagingNotification("com.instagram.android", false, false, "social"))
    }

    @Test
    fun splitsInboxLinesWithoutBreakingUrls() {
        assertEquals(
            "Pai" to "UP na vida real",
            NotificationClassifier.splitInboxLine("Pai: UP na vida real", "Família", true),
        )
        assertEquals(
            "TecnoArt" to "https://example.com/oferta",
            NotificationClassifier.splitInboxLine("https://example.com/oferta", "TecnoArt", true),
        )
        assertEquals(
            "Mercado Pago" to "Aviso: parcela disponível",
            NotificationClassifier.splitInboxLine("Aviso: parcela disponível", "Mercado Pago", false),
        )
    }
}
