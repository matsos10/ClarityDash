package pt.local.camviewer

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test

class PpppTest {
    private fun hex(s: String) = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }

    @Test fun xqNoRotation() {
        val b = byteArrayOf(1, 2, 3, 4)
        Pppp.xqEnc(b, 0, 4, 0)
        assertArrayEquals(byteArrayOf(0, 3, 2, 5), b)
    }

    @Test fun xqRoundTrip() {
        val orig = ByteArray(300) { (it * 7).toByte() }
        val b = orig.copyOf()
        Pppp.xqEnc(b, 0, b.size, 4)
        Pppp.xqDec(b, 0, b.size, 4)
        assertArrayEquals(orig, b)
    }

    @Test fun xqSimple() {
        val enc = ByteArray(32) { 1 }.also { it[31] = 0 }
        val dec = ByteArray(32).also { it[3] = 1 }
        val b = enc.copyOf(); Pppp.xqDec(b, 0, 32, 4); assertArrayEquals(dec, b)
        val c = dec.copyOf(); Pppp.xqEnc(c, 0, 32, 4); assertArrayEquals(enc, c)
    }

    @Test fun parsePunch() {
        val p = hex("f14100144241544400000000000262ca574f4e4a4d000000")
        val d = Pppp.parsePunch(p, p.size)!!
        assertEquals("BATD156362WONJM", d.id)
    }

    @Test fun p2pRdyThreeLetterPrefix() {
        val s = "f14100145848410000000000000003e24b4d4d4542000000"
        val p = hex(s)
        val d = Pppp.parsePunch(p, p.size)!!
        assertEquals("XHA994KMMEB", d.id)
        assertArrayEquals(p.copyOfRange(4, p.size), Pppp.p2pRdy(d).copyOfRange(4, p.size))
    }

    @Test fun usrChk() {
        val expected = hex(
            "f1d000b0d1000000110a2010a400ff00000000006f01010101010101010101010101010101010101010101010101010160656c686f01010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010160656c68"
        )
        assertArrayEquals(expected, Pppp.usrChk("admin", "admin", 0, ByteArray(4)))
    }

    @Test fun startVideo() {
        assertArrayEquals(hex("f1d00010d1000000110a10300400000001020304"), Pppp.startVideo(0, byteArrayOf(1, 2, 3, 4)))
    }

    @Test fun wifiSettings() {
        val expected = hex(
            "f1d00118d1000002110a01600c01000001020304" +
                "0101010101010101010101010101010100010101" +
                "726a786f64750101010101010101010101010101010101010101010101010101" +
                "7274716473627360710101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101" +
                "312f312f312f31010101010101010101" + "312f3334342f3334342f333434010101" +
                "312f312f312f31010101010101010101" + "312f312f312f31010101010101010101" +
                "312f312f312f31010101010101010101" + "01010101"
        )
        assertArrayEquals(expected, Pppp.wifiSettings("skynet", "supercrap", 0, 2, byteArrayOf(1, 2, 3, 4)))
    }

    @Test fun wifiSettingsChannel() {
        val expected = hex(
            "f1d00118d100000c110a01600c010000303574720101010101010101030101010101010100010101404253422f4f445501010101010101010101010101010101010101010101010167606a6471607272010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101010101312f312f312f31010101010101010101312f3334342f3334342f333434010101312f312f312f31010101010101010101312f312f312f31010101010101010101312f312f312f3101010101010101010101010101"
        )
        assertArrayEquals(expected, Pppp.wifiSettings("ACRC.NET", "fakepass", 2, 0xc, byteArrayOf(0x30, 0x35, 0x74, 0x72)))
    }
}
