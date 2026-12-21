<div align="center">

# Stark Mail

**Starkforge'un kendi e-posta ekosistemi: Android, Windows ve USB'den çalışan sürüm, tek tasarım dili.**

Birden çok hesabı tek yerde topla, hızlı oku, güvenle sakla.

</div>

---

## İndir

GitHub hesabı ya da Actions gerekmez (depo herkese açıksa):

| Platform | İndirme |
|---|---|
| Android | [Stark-Mail.apk](https://github.com/FaikStark/stark-mailbox/releases/download/android/Stark-Mail.apk) |
| Windows (kurulum) | [Stark-Mail-Kurulum.exe](https://github.com/FaikStark/stark-mailbox/releases/download/windows/Stark-Mail-Kurulum.exe) |
| USB'ye kur | [Stark-Mail-USB-Kurulum.exe](https://github.com/FaikStark/stark-mailbox/releases/download/windows/Stark-Mail-USB-Kurulum.exe) |
| Windows (taşınabilir zip) | [Stark-Mail-Tasinabilir.zip](https://github.com/FaikStark/stark-mailbox/releases/download/windows/Stark-Mail-Tasinabilir.zip) |

Tüm sürümler: [Releases](https://github.com/FaikStark/stark-mailbox/releases)

---

## Özellikler

- **Birden çok hesap, tek gelen kutusu.** Starkforge, Gmail, Yandex, iCloud ya da kendi posta sunucun.
- **Windows masaüstü uygulaması.** Kurulumlu sürüm ya da USB belleğe kurup her bilgisayarda aç.
- **USB kurulum sihirbazı.** Birkaç tıkla programı USB'ye kopyalar; hesapların kopyalanmaz.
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

## Windows sürümünü edinmek

1. **Actions** sekmesinden **Windows**'ı seç, **Run workflow** düğmesine bas.
2. İş bitince **Stark-Mail-Kurulum** (kurulum dosyası) ve **Stark-Mail-Tasinabilir** (USB için hazır klasör) çıktılarını indir.
3. `Stark-Mail-Kurulum.exe` ile kur.

> Uygulama imzasızdır; Windows ilk açılışta "Bilinmeyen yayımcı" uyarısı gösterebilir. **Daha fazla bilgi → Yine de çalıştır** ile devam edebilirsin.

### USB kurulum sihirbazı

1. Kurulu Stark Mail'de **Ayarlar → USB'ye kur…** seç.
2. USB belleği seç (ya da bir klasör göster), bilgileri onayla.
3. Kopyalama bitince USB'deki `StarkMail` klasöründen `Stark Mail.exe` ile aç.

- Sihirbaz yalnızca ana programdan çalışır, USB sürümünde görünmez.
- Hesap ve parola bilgilerin USB'ye **kopyalanmaz**. USB'de ilk açılışta yeni bir ana parola belirlersin; hesaplar o USB'de şifreli kalır.
- USB sürümünde ana parola zorunludur, çünkü cihaz anahtarı başka bilgisayara taşınamaz.

## Depo içeriği

| Dosya | Açıklama |
| --- | --- |
| `stark-android.zip` | Android uygulamasının kaynak kodu |
| `.github/workflows/build.yml` | APK'yı derleyen GitHub Actions iş akışı |
| `desktop/` | Windows uygulamasının kaynak kodu (Electron) ve USB sihirbazı |
| `.github/workflows/desktop.yml` | Windows kurulum dosyasını ve taşınabilir sürümü derleyen iş akışı |

## Sürüm notları

**Windows 1.1**
- USB kurulumundaki "app.asar yok" hatası giderildi (gerçek dosya kopyalanıyor, kopya sonrası boyut doğrulaması var).
- Yeni: `Stark-Mail-USB-Kurulum.exe` (Actions → Windows → artifact "Stark-Mail-USB-Kurulum"). Aç, USB'yi seç, "USB'ye kur".
- Okul/iş ağlarında bağlantı: 993 engelliyse otomatik 143, 465 engelliyse otomatik 587 denenir; zaman aşımı kısaldı; hata mesajı nedeni açıklar.

**2.9**
- Koyu temada mail gövdesi siyah zeminde, açık yazıyla gösterilir (Ayarlar'dan kapatılabilir).
- Gelen kutusunda sola kaydır: sil, sağa kaydır: arşivle. İkisinde de 5 saniye "Geri al".
- Göndermeden önce 6 saniye "Geri al"; gönderim başarısız olursa mail kaybolmaz, yazma ekranı geri açılır.
- Zamanlanmış gönderme (1 saat sonra, bu akşam, yarın sabah ya da istediğin tarih/saat) ve zamanlanmışları iptal etme.
- Gelen kutusunda Tümü / Okunmamış / Yıldızlı / Ekli filtreleri.
- Parmak iziyle (ya da ekran kilidiyle) uygulama kilidi.
- Hesap yedeği: hesapları parolayla şifreli dosyaya yedekle, yeni telefonda geri yükle.

**2.8**
- Açılışta çökmeye yol açan hata düzeltildi (arka plan kontrol işi manifestte tanımlı değildi).

**2.7**
- Açılışta hata olursa uygulama kapanmak yerine hata metnini gösterir ve kopyalatır.

**2.6**
- Sabit bildirimsiz mod artık yaklaşık **5 dakikada bir** kontrol eder.

**2.5**
- Varsayılan bildirim modu periyodik kontrol oldu (sabit bildirimsiz, daha kararlı). Anlık mod Ayarlar'dan isteğe bağlı açılır.

**2.4**
- Arka plan bildirim servisi çökmelere karşı sağlamlaştırıldı.
- Uygulama beklenmedik şekilde kapanırsa sonraki açılışta hata kaydı gösterilir ve kopyalanabilir.

**Windows 1.0**
- İlk masaüstü sürümü: çoklu hesap, anlık bildirim, arama, ekler, yanıtla / ilet.
- USB kurulum sihirbazı ve taşınabilir sürüm.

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
