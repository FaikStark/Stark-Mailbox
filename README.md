# Stark (Android)
IMAP/SMTP e-posta istemcisi. Arayüz tamamen yerel (native) Android bileşenleriyle çizilir; WebView yalnızca mail gövdesini göstermek için kullanılır (betik kapalı, uzak görseller izin verilene kadar engelli).

## Hesap ekleme
Hesap ekle ekranında sağlayıcı olarak **Starkforge**, Gmail, Yandex, iCloud veya Diğer (elle) seçilir.
Starkforge: sunucu `venus.hostingdunyam.net`, IMAP 993, SMTP 465; kullanıcı adı ve şifre e-posta hesabınınkidir.

## APK indirme
Kod GitHub'a gönderilince **Actions > APK** iş akışını çalıştır. Bitince sayfadaki `stark-apk` dosyasını indir, zip'i aç, APK'yı kur.

Not: Bu bir hata ayıklama (debug) APK'sıdır. İmza her derlemede değiştiği için yeni sürümü kurmadan önce eskisini kaldırman gerekir.
