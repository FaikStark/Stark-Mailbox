<div align="center">

# Stark Mail

**Starkforge'un kendi e-posta ekosistemi: web, mobil, tek tasarım dili.**

Birden çok hesabı tek yerde topla, hızlı oku, güvenle sakla.

</div>

---

## Özellikler

- **Birden çok hesap, tek gelen kutusu.** Starkforge, Gmail, Yandex, iCloud ya da kendi posta sunucun.
- **Gerçek yerel Android uygulaması.** Web sarmalayıcı değil: ekranlar Android bileşenleriyle çizilir, yalnızca mail gövdesi güvenli bir görüntüleyicide açılır.
- **Anlık bildirim.** Yeni e-posta gelince, uygulama kapalıyken bile haber verir.
- **Hızlı eşitleme.** Gönderdiğin, sildiğin ya da okuduğun mail diğer klasörlerde de hemen güncellenir.
- **Akıcı kullanım.** Kaydırarak sil / okundu yap, arama, klasör çekmecesi, ekler, yanıtla, tümünü yanıtla, ilet, taslak, imza.
- **Koyu ve açık tema.**
- **Türkçe arayüz.**

## Gizlilik ve güvenlik

- Hesap bilgilerin **yalnızca bu cihazda**, AES-256-GCM ile şifreli saklanır. Hiçbir sunucuya gönderilmez.
- **Ana parola isteğe bağlıdır.** Ayarlar'dan açabilir ya da kapatabilirsin. Kapalıyken anahtar, telefonun güvenli anahtar deposunda tutulur.
- Uzak görseller mailin tam görünmesi için otomatik yüklenir.
- Mail içeriği, betik çalıştırılmayan yalıtılmış bir görüntüleyicide gösterilir.
- Yedek ya da reklam yok. Verin senin.

## Android uygulamasını edinmek

1. Bu sayfanın üstündeki **Actions** sekmesine gir.
2. Soldan **APK**'yı seç, **Run workflow** düğmesine bas.
3. İş bitince (yeşil tik) çalışmanın içindeki **Stark-Mail** dosyasını indir, zip'i aç.
4. `Stark-Mail.apk` dosyasını telefonuna kur.

> Bu bir hata ayıklama (debug) APK'sıdır. İmza her derlemede değiştiği için yeni sürümü kurmadan önce eskisini kaldırman gerekir.

## Depo içeriği

| Dosya | Açıklama |
| --- | --- |
| `stark-android.zip` | Android uygulamasının kaynak kodu |
| `.github/workflows/build.yml` | APK'yı derleyen GitHub Actions iş akışı |

## Sürüm notları

**2.3**
- Bildirim modu seçilebilir: **Anlık** (sabit bildirimi gizlenebilir) ya da sabit bildirimsiz **15 dakikada bir** kontrol.

**2.2**
- Yeni e-posta bildirimleri (IMAP IDLE ile anlık).
- Ana parola ilk açılışta sorulmaz, Ayarlar'dan açılır.
- Gönderme, silme ve liste yenileme birbirini beklemez; gönderilen mail Gönderilenler'de hemen görünür.
- Uygulama adı **Stark Mail** oldu.

**2.1**
- Ana parolayı Ayarlar'dan açıp kapatma.
- Uzak görseller her zaman gösterilir.

**2.0**
- Tamamen yerel arayüz (WebView'siz).
- Starkforge hesabı için hazır sağlayıcı seçeneği.

---

<div align="center">

Starkforge · **starkforge.site**

</div>
