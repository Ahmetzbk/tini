# Tını — müzik önerileri (plan)

Kaynak: "Yapay Zeka Destekli Müzik Öneri Uygulaması" belgesi (ruh hâline göre öneri, beğen/beğenme,
haftalık "Sana Özel Keşif", önerilerin en az %30'u hiç dinlenmemiş sanatçılardan, öneri < 3 sn).

## Neden bu yol
- Spotify Web API kullanılmıyor: öneri/ML yasağı, kapalı uçlar, geliştirici modunda 5 kullanıcı sınırı.
- Kullanıcı kendi verisini Spotify'dan indirir (Hesap → Gizlilik → Verilerini indir) ve ZIP'i yükler.
  Dosya tarayıcıda açılır; sunucuya yalnızca sanatçı adları gider (Deezer'da eşlemek için).
- Zenginleştirme: Deezer (benzer sanatçı, popüler şarkılar, tür, 30 sn önizleme), MusicBrainz (etiketler).

## Sürüm 1 (bu iş)
1. Yükleme: ZIP veya JSON (hesap verisi `StreamingHistory_music_*.json`, `YourLibrary.json`,
   `Playlist*.json`; genişletilmiş geçmiş `Streaming_History_Audio_*.json`). Beklerken: sanatçı seçerek başla.
2. Profil: en çok dinlenen sanatçı/şarkı, saatler, atlama oranı, türler.
3. İlk defa dinle: hiç dinlenmemiş sanatçılar, "X ve Y'yi sevdiğin için", 3 önizleme, beğen/beğenme.
4. Ruh hâli listeleri: Enerjik, Sakin, Hüzünlü, Odak, Parti, Gece (tür + etiket + dinleme saatin).
5. Tür listeleri, Haftanın keşfi (haftaya göre sabit tohum), Unuttuğun favoriler.
6. Çıkış: Spotify'da aç (şarkı bağlantısı ya da arama), listeyi kopyala/indir (TuneMyMusic/Soundiiz ile
   Spotify'a aktarılır).
7. Beğen/beğenme öneriyi değiştirir (cihazda saklanır). "Verimi sil" her şeyi siler.

## Sonra
- Haftalık e-posta/bildirim (hesap gerekir), sosyal paylaşım kartı, MusicBrainz/ListenBrainz ile derin
  benzerlik, abonelik.
