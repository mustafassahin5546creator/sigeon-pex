# Sigeon Pex

Mahallenin çatılarında yaşayan bir güvercinsin. Uç, aşağıdakilerin üstüne sıç, puan topla, yere değme.

Oyna: https://sigeon-pex-meb.vercel.app

## Puanlar

| Hedef | XP | Ne olur |
| --- | --- | --- |
| Araba | 5 | Korna çalar |
| İnsan | 10 | Bağırıp en yakın binaya kaçar |
| Güvercin | 20 | Başka oyuncu ya da yabani güvercin |
| Çocuk | 30 | Seni görür, merdivenden çatıya çıkıp terlik fırlatır |

Yola düşersen araba ezer. Kaldırıma düşersen bir çocuk tutar: **E**'ye art arda bas, yoksa yola fırlatır. İnsana ateş edersen kendini kuş kafesinde bulursun.

## Tuşlar

Boşluk yüksel, Ctrl (ya da C) alçal, fare baktığın yöne uç, sol tık sıç, 1 silahı çek/bırak, sağ tık nişan, sol tık ateş, R doldur, E çocuktan kurtul, Tab puan tablosu.

## LAN sürümü

[Son sürümü indir](https://github.com/mustafassahin5546creator/sigeon-pex/releases/latest). `Kurulum` tek tıkla kurulur, `Tasinabilir` kurulum istemez.

1. Sunucuyu kuracak kişi uygulamayı açar, **LAN → Sunucu kur** der. Güvenlik duvarı sorusunda erişime izin verir.
2. Aynı ağdakiler uygulamada **LAN** listesinden girer. Uygulaması olmayan, tarayıcıya mola ekranında yazan adresi (`http://192.168.x.x:47800`) yazar.

Uygulama imzasız olduğu için Windows ilk açılışta uyarı gösterebilir: Ek bilgi → Yine de çalıştır.

Kullandığı kapılar: TCP 47800 (doluysa 47801-47809), ağda bulma için UDP 47801.

## Gecikme nasıl düşük tutuluyor

- Kendi güvercinin tarayıcıda hareket eder, tuşa bastığın karede tepki verir. Sunucu yalnızca isabetleri hesaplar.
- Arabalar sunucu saatinin fonksiyonudur, insanlar yol parçası olarak bir kez gönderilir. Bu yüzden 70 araba ve 64 insan ağı doldurmaz: oyuncu başına saniyede birkaç KB.
- Konumlar 19 baytlık ikili paketle gider. LAN'da saniyede 60 kez.
- TCP_NODELAY açık, sıkıştırma kapalı. Hat tıkanırsa eski konumlar kuyruğa girmez, atlanır.
- Diğer oyuncuların yumuşatma payı hattın ölçülen titremesine göre ayarlanır.

## Geliştirme

```
npm install
npm run dev            # http://127.0.0.1:5190
npm test               # oyun kuralları
npm run build
node tools/mptest.mjs lan                  # LAN uçtan uca
npm run server:dev                         # worldwide sunucusu (wrangler)
node tools/mptest.mjs http://127.0.0.1:8791
npm run lan -- "Sunucu adı" 12 şifre       # uygulamasız LAN sunucusu
npm --prefix desktop install && npm run desktop
```

`shared/` oyun kurallarıdır ve üç yerde aynen çalışır: Cloudflare Durable Object, LAN sunucusu, tarayıcıdaki antrenman.
