# BloxForge Android APK Klasörü

Bu klasör, proje bir GitHub deposuna (`main` veya `master` dalına) yüklendiğinde `.github/workflows/android-apk.yml` iş akışı tarafından otomatik olarak derlenecek gerçek **`bloxforge.apk`** dosyasının kaydedileceği hedeftir.

## Nasıl İndirilir?
1. Bu projeyi kendi GitHub deponuza yükleyin (`git push`).
2. GitHub deponuzdaki **Actions** sekmesinde `Build and Publish bloxforge.apk` işleminin tamamlanmasını bekleyin.
3. İşlem bittiğinde `apk/bloxforge.apk` dosyası otomatik olarak bu klasöre eklenecektir; doğrudan `apk/bloxforge.apk` bağlantısından veya Actions altındaki **bloxforge-apk** çıktısından indirebilirsiniz.
