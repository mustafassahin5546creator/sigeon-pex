// Kozmetik kataloğu. Sıra numarası ağdan gider: sıralamayı bozma, yenileri sona ekle.
// xp: toplam XP bu sayıya ulaşınca açılır (0 = baştan açık)
export const COLORS = [
  { n: 'Klasik gri', b: '#8d97a3', b2: '#b9c1c9', bar: '#33383f', n1: '#2f8f6b', n2: '#7a4aa0' },
  { n: 'Barış beyazı', b: '#f1f1ee', b2: '#ffffff', bar: '#d4d6d8', n1: '#ece8e0', n2: '#dfe5ec' },
  { n: 'Gece siyahı', b: '#2a2c33', b2: '#43464f', bar: '#121317', n1: '#1f7d63', n2: '#5a3a86' },
  { n: 'Çikolata', b: '#8a5a3b', b2: '#b98a63', bar: '#4a2c1a', n1: '#c98a4b', n2: '#7c3f2a' },
  { n: 'Şeker pembe', b: '#f29bb7', b2: '#ffc9d8', bar: '#c4527a', n1: '#ff7aa8', n2: '#b46be0' },
  { n: 'Turkuaz', b: '#3fb6b2', b2: '#8fe0da', bar: '#17646b', n1: '#f2c14e', n2: '#2b7a9b' },
  { n: 'Sarı-lacivert', b: '#f3c41c', b2: '#ffe27a', bar: '#1a2f6b', n1: '#1a2f6b', n2: '#24408f' },
  { n: 'Sarı-kırmızı', b: '#f0a81c', b2: '#ffd070', bar: '#a01622', n1: '#b31b28', n2: '#d2353f' },
  { n: 'Siyah-beyaz', b: '#e9e9e9', b2: '#ffffff', bar: '#15161a', n1: '#17181c', n2: '#2c2e35' },
  { n: 'Bordo-mavi', b: '#7c1f3c', b2: '#a8405f', bar: '#2f8fd0', n1: '#3aa0e2', n2: '#1f6fae' },
  { n: 'Altın', b: '#d9a520', b2: '#ffe08a', bar: '#8a5f0a', n1: '#fff0b0', n2: '#e0b030', xp: 1000 },
];
export const HATS = [
  { n: 'Şapkasız' }, { n: 'Kasket' }, { n: 'Kovboy' }, { n: 'Silindir' }, { n: 'Parti külahı' }, { n: 'Aşçı' }, { n: 'Baret' }, { n: 'Mezuniyet kepi' }, { n: 'Bere' }, { n: 'Viking', xp: 300 }, { n: 'Taç', xp: 750 },
];
export const GLASSES = [{ n: 'Gözlüksüz' }, { n: 'Güneş gözlüğü' }, { n: 'Yuvarlak' }, { n: '3D gözlük' }, { n: 'Kalp' }, { n: 'Piksel', xp: 200 }];
export const NECKS = [{ n: 'Boş' }, { n: 'Kravat' }, { n: 'Papyon' }, { n: 'Atkı' }, { n: 'Nazar boncuğu' }, { n: 'Altın zincir', xp: 400 }];
export const BACKS = [{ n: 'Boş' }, { n: 'Pelerin' }, { n: 'Okul çantası' }, { n: 'Simit' }, { n: 'Roket', xp: 500 }];

// kediler: b tüy, b2 karın, s çizgi, pt kulak ve bacak (bar ve n1 menüdeki renk düğmesi için)
export const COATS = [
  { n: 'Tekir', b: '#8f7f6b', b2: '#d9cdb8', s: '#4c4035', eye: '#b7d451', pat: 'tabby', bar: '#4c4035', n1: '#d9cdb8' },
  { n: 'Sarman', b: '#e8954a', b2: '#fbe3c2', s: '#c4671f', eye: '#e9b32e', pat: 'tabby', bar: '#c4671f', n1: '#fbe3c2' },
  { n: 'Kara kedi', b: '#26262b', b2: '#303036', s: '#17171a', eye: '#f2d12e', pat: 'plain', bar: '#17171a', n1: '#f2d12e' },
  { n: 'Pamuk', b: '#f7f5f0', b2: '#ffffff', s: '#dcd8d0', eye: '#58b6e8', pat: 'plain', bar: '#dcd8d0', n1: '#58b6e8' },
  { n: 'Smokin', b: '#212126', b2: '#fbfaf6', s: '#101013', eye: '#8fd16a', pat: 'tux', bar: '#fbfaf6', n1: '#8fd16a' },
  { n: 'Üç renkli', b: '#2b2726', b2: '#fbf7ee', s: '#e08a3c', eye: '#c7cf4e', pat: 'calico', bar: '#e08a3c', n1: '#fbf7ee' },
  { n: 'Duman', b: '#75808f', b2: '#a5afbb', s: '#525b68', eye: '#f0a92c', pat: 'plain', bar: '#525b68', n1: '#f0a92c' },
  { n: 'Siyam', b: '#ecdcc2', b2: '#f7eddc', s: '#5a4030', eye: '#4fa8ea', pat: 'plain', pt: '#5a4030', paw: '#4a3427', mask: '#6b4c39', mz: '#5a4030', tail: '#5a4030', bar: '#5a4030', n1: '#4fa8ea' },
  { n: 'Van kedisi', b: '#fdfbf6', b2: '#ffffff', s: '#e3d9c8', eye: '#4fb0f0', odd: '#f0b02c', pat: 'plain', tail: '#d98a45', bar: '#4fb0f0', n1: '#f0b02c' },
  { n: 'Altın', b: '#e0ad28', b2: '#ffeaa0', s: '#9a6a0c', eye: '#2fd0a0', pat: 'tabby', bar: '#9a6a0c', n1: '#fff0b0', xp: 1000 },
];
export const CATBACKS = [{ n: 'Boş' }, { n: 'Jetpack', xp: 200, tip: 'Havada Boşluk: 20 sn uç' }];

export const CATSLOTS = [
  { k: 'color', n: 'Tüy', list: COATS }, { k: 'hat', n: 'Şapka', list: HATS }, { k: 'glasses', n: 'Gözlük', list: GLASSES }, { k: 'neck', n: 'Boyun', list: NECKS }, { k: 'back', n: 'Sırt', list: CATBACKS },
];
export const SLOTS = [
  { k: 'color', n: 'Tüy rengi', list: COLORS }, { k: 'hat', n: 'Şapka', list: HATS }, { k: 'glasses', n: 'Gözlük', list: GLASSES }, { k: 'neck', n: 'Boyun', list: NECKS }, { k: 'back', n: 'Sırt', list: BACKS },
];
export const levelOf = (xp) => Math.floor(Math.sqrt(xp / 25)) + 1;
export const levelXp = (l) => (l - 1) * (l - 1) * 25;
