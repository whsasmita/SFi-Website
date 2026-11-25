/**
 * Address Normalizer for SFi (Semantic Flood Inventory) Frontend
 * Normalizes mixed Thai-English administrative addresses and geocoded locations
 * into uniform, clean, professional English addresses.
 */

// 1. Thai Administrative Affixes & Common Toponym Keywords
const ADMIN_PREFIX_MAP = [
  // Highway / Rural Road Codes (e.g. ชพ.2021, นฐ.1012)
  { regex: /^ชพ\.(\d+)/g, en: 'Chumphon Rural Road $1', suffix: '' },
  { regex: /^สข\.(\d+)/g, en: 'Songkhla Rural Road $1', suffix: '' },
  { regex: /^นฐ\.(\d+)/g, en: 'Nakhon Pathom Rural Road $1', suffix: '' },
  { regex: /^รบ\.(\d+)/g, en: 'Ratchaburi Rural Road $1', suffix: '' },
  { regex: /^ตร\.(\d+)/g, en: 'Trat Rural Road $1', suffix: '' },
  { regex: /^กบ\.(\d+)/g, en: 'Krabi Rural Road $1', suffix: '' },
  { regex: /^ปข\.(\d+)/g, en: 'Prachuap Rural Road $1', suffix: '' },
  { regex: /^นศ\.(\d+)/g, en: 'Nakhon Si Thammarat Rural Road $1', suffix: '' },
  { regex: /^ทล\.(\d+)/g, en: 'Highway $1', suffix: '' },

  { regex: /จังหวัด\s*/g, en: '', suffix: ' Province' },
  { regex: /จ\.\s*/g, en: '', suffix: ' Province' },
  { regex: /อำเภอเมือง\s*/g, en: 'Mueang ', suffix: ' District' },
  { regex: /อ\.เมือง\s*/g, en: 'Mueang ', suffix: ' District' },
  { regex: /อำเภอ\s*/g, en: '', suffix: ' District' },
  { regex: /อ\.\s*/g, en: '', suffix: ' District' },
  { regex: /เทศบาลนคร\s*/g, en: '', suffix: ' City Municipality' },
  { regex: /เทศบาลเมือง\s*/g, en: '', suffix: ' Town Municipality' },
  { regex: /เทศบาลตำบล\s*/g, en: '', suffix: ' Subdistrict Municipality' },
  { regex: /ทน\.\s*/g, en: '', suffix: ' City Municipality' },
  { regex: /ทม\.\s*/g, en: '', suffix: ' Town Municipality' },
  { regex: /ทต\.\s*/g, en: '', suffix: ' Subdistrict Municipality' },
  { regex: /ตำบล\s*/g, en: '', suffix: ' Subdistrict' },
  { regex: /ต\.\s*/g, en: '', suffix: ' Subdistrict' },
  { regex: /หมู่บ้าน\s*/g, en: 'Ban ', suffix: ' Village' },
  { regex: /หมู่ที่\s*(\d+)/g, en: 'Moo $1', suffix: '' },
  { regex: /หมู่\s*(\d+)/g, en: 'Moo $1', suffix: '' },
  { regex: /ม\.\s*(\d+)/g, en: 'Moo $1', suffix: '' },
  { regex: /ชุมชน\s*/g, en: '', suffix: ' Community' },
  { regex: /ถนน\s*/g, en: '', suffix: ' Road' },
  { regex: /ถ\.\s*/g, en: '', suffix: ' Road' },
  { regex: /ซอย\s*/g, en: 'Soi ', suffix: '' },
  { regex: /ซ\.\s*/g, en: 'Soi ', suffix: '' },
  { regex: /คลอง\s*/g, en: 'Khlong ', suffix: '' },
  { regex: /แม่น้ำ\s*/g, en: '', suffix: ' River' },
  { regex: /สะพาน\s*/g, en: '', suffix: ' Bridge' },
  { regex: /แยก\s*/g, en: '', suffix: ' Intersection' },
  { regex: /โรงเรียน\s*/g, en: '', suffix: ' School' },
  { regex: /รร\.\s*/g, en: '', suffix: ' School' },
  { regex: /วัด\s*/g, en: 'Wat ', suffix: '' },
  { regex: /มัสยิด\s*/g, en: '', suffix: ' Mosque' },
  { regex: /ที่ว่าการอำเภอ\s*/g, en: '', suffix: ' District Office' },
  { regex: /สถานีตำรวจ\s*/g, en: '', suffix: ' Police Station' },
  { regex: /โรงพยาบาล\s*/g, en: '', suffix: ' Hospital' },
  { regex: /รพ\.\s*/g, en: '', suffix: ' Hospital' },
  { regex: /สำนักงาน\s*/g, en: '', suffix: ' Office' },
  { regex: /ศูนย์\s*/g, en: '', suffix: ' Center' },
  { regex: /ตรวจคนเข้าเมือง\s*/g, en: 'Immigration ', suffix: '' },
  { regex: /ท่าอากาศยาน\s*/g, en: '', suffix: ' Airport' },
  { regex: /สนามบิน\s*/g, en: '', suffix: ' Airport' },
  { regex: /ประเทศไทย/g, en: 'Thailand', suffix: '' }
];

// 2. Comprehensive Thai-to-English Toponym Dictionary (Provinces, Districts, Subdistricts)
const THAI_TO_EN_TOPONYMS = {
  // Country & Generic
  'ประเทศไทย': 'Thailand',

  // 77 Provinces
  'สงขลา': 'Songkhla',
  'ชุมพร': 'Chumphon',
  'นครศรีธรรมราช': 'Nakhon Si Thammarat',
  'นราธิวาส': 'Narathiwat',
  'ปัตตานี': 'Pattani',
  'พัทลุง': 'Phatthalung',
  'เพชรบุรี': 'Phetchaburi',
  'ประจวบคีรีขันธ์': 'Prachuap Khiri Khan',
  'ตรัง': 'Trang',
  'กระบี่': 'Krabi',
  'สุราษฎร์ธานี': 'Surat Thani',
  'สตูล': 'Satun',
  'ยะลา': 'Yala',
  'ตราด': 'Trat',
  'นครปฐม': 'Nakhon Pathom',
  'ราชบุรี': 'Ratchaburi',
  'สมุทรสาคร': 'Samut Sakhon',
  'สมุทรสงคราม': 'Samut Songkhram',
  'กรุงเทพมหานคร': 'Bangkok',
  'กรุงเทพฯ': 'Bangkok',
  'กทม': 'Bangkok',
  'เชียงใหม่': 'Chiang Mai',
  'เชียงราย': 'Chiang Rai',
  'ลำปาง': 'Lampang',
  'ลำพูน': 'Lamphun',
  'แม่ฮ่องสอน': 'Mae Hong Son',
  'น่าน': 'Nan',
  'พะเยา': 'Phayao',
  'แพร่': 'Phrae',
  'อุตรดิตถ์': 'Uttaradit',
  'ตาก': 'Tak',
  'สุโขทัย': 'Sukhothai',
  'พิษณุโลก': 'Phitsanulok',
  'พิจิตร': 'Phichit',
  'กำแพงเพชร': 'Kamphaeng Phet',
  'เพชรบูรณ์': 'Phetchabun',
  'นครสวรรค์': 'Nakhon Sawan',
  'อุทัยธานี': 'Uthai Thani',
  'สิงห์บุรี': 'Sing Buri',
  'ชัยนาท': 'Chai Nat',
  'อ่างทอง': 'Ang Thong',
  'ลพบุรี': 'Lopburi',
  'สระบุรี': 'Saraburi',
  'พระนครศรีอยุธยา': 'Phra Nakhon Si Ayutthaya',
  'อยุธยา': 'Ayutthaya',
  'ปทุมธานี': 'Pathum Thani',
  'นนทบุรี': 'Nonthaburi',
  'สมุทรปราการ': 'Samut Prakan',
  'นครนายก': 'Nakhon Nayok',
  'ปราจีนบุรี': 'Prachinburi',
  'สระแก้ว': 'Sa Kaeo',
  'ฉะเชิงเทรา': 'Chachoengsao',
  'ชลบุรี': 'Chonburi',
  'ระยอง': 'Rayong',
  'จันทบุรี': 'Chanthaburi',
  'กาญจนบุรี': 'Kanchanaburi',
  'สุพรรณบุรี': 'Suphan Buri',
  'ขอนแก่น': 'Khon Kaen',
  'อุดรธานี': 'Udon Thani',
  'เลย': 'Loei',
  'หนองคาย': 'Nong Khai',
  'บึงกาฬ': 'Bueng Kan',
  'หนองบัวลำภู': 'Nong Bua Lamphu',
  'สกลนคร': 'Sakon Nakhon',
  'นครพนม': 'Nakhon Phanom',
  'มุกดาหาร': 'Mukdahan',
  'กาฬสินธุ์': 'Kalasin',
  'มหาสารคาม': 'Maha Sarakham',
  'ร้อยเอ็ด': 'Roi Et',
  'ยโสธร': 'Yasothon',
  'อำนาจเจริญ': 'Amnat Charoen',
  'อุบลราชธานี': 'Ubon Ratchathani',
  'ศรีสะเกษ': 'Sisaket',
  'สุรินทร์': 'Surin',
  'บุรีรัมย์': 'Buriram',
  'นครราชสีมา': 'Nakhon Ratchasima',
  'โคราช': 'Nakhon Ratchasima',
  'ชัยภูมิ': 'Chaiyaphum',
  'พังงา': 'Phang Nga',
  'ภูเก็ต': 'Phuket',
  'ระนอง': 'Ranong',

  // Key Districts, Subdistricts & Localities in Dataset
  'หาดใหญ่': 'Hat Yai',
  'ทุ่งตำเสา': 'Thung Tam Sao',
  'ศาลาลุงทอง': 'Sala Lung Thong',
  'คอหงส์': 'Kho Hong',
  'คลองแห': 'Khlong Hae',
  'คลองอู่ตะเภา': 'Khlong U-Taphao',
  'บางสะพาน': 'Bang Saphan',
  'บางสะพานน้อย': 'Bang Saphan Noi',
  'เขาสมิง': 'Khao Saming',
  'บ่อไร่': 'Bo Rai',
  'สะตอ': 'Sato',
  'บ่อพลอย': 'Bo Phloi',
  'หนองบอน': 'Nong Bon',
  'ด่านชุมพล': 'Dan Chumphon',
  'แหลมงอบ': 'Laem Ngop',
  'เกาะช้าง': 'Ko Chang',
  'บางปิด': 'Bang Pit',
  'บางเบ้า': 'Bang Bao',
  'ปากคลองบางกระดาน': 'Pak Khlong Bang Kradan',
  'สุไหงโก-ลก': 'Su-ngai Kolok',
  'สุไหงปาดี': 'Su-ngai Padi',
  'ตากใบ': 'Tak Bai',
  'รือเสาะ': 'Rueso',
  'ปาเสมัส': 'Pasemas',
  'ปากพนัง': 'Pak Phanang',
  'บางพระ': 'Bang Phra',
  'แหลมตะลุมพุก': 'Laem Talumphuk',
  'หัวไทร': 'Hua Sai',
  'เชียรใหญ่': 'Chian Yai',
  'ชะอวด': 'Cha-uat',
  'ท่าศาลา': 'Tha Sala',
  'สิชล': 'Sichon',
  'นครชัยศรี': 'Nakhon Chai Si',
  'สามพราน': 'Sam Phran',
  'กระทุ่มแบน': 'Krathum Baen',
  'เมือง': 'Mueang',
  'เมืองสงขลา': 'Mueang Songkhla',
  'เมืองหาดใหญ่': 'Hat Yai City',
  'เมืองชุมพร': 'Mueang Chumphon',
  'นาชะอัง': 'Na Cha-ang',
  'เมืองพัทลุง': 'Mueang Phatthalung',
  'ควนขนุน': 'Khuan Khanun',
  'เมืองตรัง': 'Mueang Trang',
  'กันตัง': 'Kantang',
  'ห้วยยอด': 'Huai Yot',
  'นาโยง': 'Na Yong',
  'เมืองนราธิวาส': 'Mueang Narathiwat',
  'เมืองยะลา': 'Mueang Yala',
  'เบตง': 'Betong',
  'เมืองปัตตานี': 'Mueang Pattani',
  'หนองจิก': 'Nong Chik',
  'ยะหริ่ง': 'Yaring',
  'สายบุรี': 'Sai Buri',
  'อ่าวลึก': 'Ao Luek',
  'อ่าวลึกใต้': 'Ao Luek Tai',
  'เขาพนม': 'Khao Phanom',
  'ทับปริก': 'Thapprik',
  'ปารัช': 'Parat',
  'กระบี่ใหญ่': 'Krabi Yai',
  'พุนพิน': 'Phunphin',
  'เวียงสระ': 'Wiang Sa',
  'พระแสง': 'Phra Saeng',
  'เคียนซา': 'Khian Sa',
  'บ้านนาเดิม': 'Ban Na Doem',
  'กาญจนดิษฐ์': 'Kanchanadit',
  'ดอนสัก': 'Don Sak',
  'เกาะสมุย': 'Ko Samui',
  'เกาะพะงัน': 'Ko Pha-ngan',
  'ชอนไพร': 'Chonphrai',
  'สะเดียง': 'Sadiang',
  'บ้านโป่ง': 'Ban Pong',
  'หัวสะพาน': 'Hua Saphan',
  'เพชรบุรี': 'Phetchaburi',
  'ท่ายาง': 'Tha Yang',
  'ชะอำ': 'Cha-am',
  'ปราณบุรี': 'Pran Buri',
  'หัวหิน': 'Hua Hin',
  'กุยบุรี': 'Kui Buri',
  'ทับสะแก': 'Thap Sakae',
  'ละแม': 'Lamae',
  'หลังสวน': 'Lang Suan',
  'สวี': 'Sawi',
  'ท่าแซะ': 'Tha Sae',
  'ปะทิว': 'Pathio',
  'สะเดา': 'Sadao',
  'นาหม่อม': 'Na Mom',
  'สิงหนคร': 'Singhanakhon',
  'สทิงพระ': 'Sathing Phra',
  'ระโนด': 'Ranot',
  'กระแสสินธุ์': 'Krasae Sin',
  'รัตภูมิ': 'Rattaphum',
  'บางกล่ำ': 'Bang Klam',
  'ควนเนียง': 'Khuan Niang',
  'คลองหอยโข่ง': 'Khlong Hoi Khong',
  'จะนะ': 'Chana',
  'เทพา': 'Thepha',
  'นาทวี': 'Na Thawi',
  'สะบ้าย้อย': 'Saba Yoi',
  'ควนโดน': 'Khuan Don',
  'ควนกาหลง': 'Khuan Kalong',
  'ท่าแพ': 'Tha Phae',
  'ละงู': 'La-ngu',
  'ทุ่งหว้า': 'Thung Wa',
  'มะนัง': 'Manang',
  'บันนังสตา': 'Bannang Sata',
  'ธารโต': 'Than To',
  'ยะหา': 'Yaha',
  'รามัน': 'Raman',
  'กาบัง': 'Kabang',
  'กรงปินัง': 'Krong Pinang',
  'บาเจาะ': 'Bacho',
  'ยี่งอ': 'Yi-ngo',
  'ระแงะ': 'Ra-ngae',
  'รือเสาะ': 'Rueso',
  'ศรีสาคร': 'Si Sakhon',
  'แว้ง': 'Waeng',
  'สุคิริน': 'Sukhirin',
  'เจาะไอร้อง': 'Cho-airong',
  'สุไหงปาดี': 'Su-ngai Padi',
  'โพธิ์ทอง': 'Pho Thong',
  'ท่าศาลา': 'Tha Sala',
  'พรหมคีรี': 'Phrom Khiri',
  'ลานสกา': 'Lan Saka',
  'ทุ่งสง': 'Thung Song',
  'ร่อนพิบูลย์': 'Ron Phibun',
  'ชะอวด': 'Cha-uat',
  'บางขัน': 'Bang Khan',
  'ถ้ำพรรณรา': 'Tham Phannara',
  'จุฬาภรณ์': 'Chulabhorn',
  'พระพรหม': 'Phra Phrom',
  'นบพิตำ': 'Nopphitam',
  'ช้างกลาง': 'Chang Klang',
  'เฉลิมพระเกียรติ': 'Chaloem Phra Kiat',

  // Common POI / Road words
  'พระราม 2': 'Rama 2',
  'พระราม 1': 'Rama 1',
  'เพชรเกษม': 'Phetkasem',
  'บรมราชชนนี': 'Borommaratchachonnani',
  'มาลัยแมน': 'Malaiman',
  'สุขสวัสดิ์': 'Suksawat',
  'สุขุมวิท': 'Sukhumvit',
  'พลับพลา': 'Phlapphla',
  'เมืองเก่าพัฒนา': 'Mueang Kao Phatthana',
  'ตรอกป่าไหม': 'Trok Pa Mai',
  'ชุมชนหลังด่าน': 'Lang Dan Community'
};

/**
 * Normalizes a single address segment (between commas) from Thai into English.
 * @param {string} rawSegment
 * @returns {string} Clean English segment
 */
function normalizeSegment(rawSegment) {
  if (!rawSegment) return '';
  let seg = rawSegment.trim();
  if (!seg) return '';

  // 1. If it's already purely English, numbers, or symbols, return directly
  const hasThai = /[\u0E00-\u0E7F]/.test(seg);
  if (!hasThai) {
    return seg;
  }

  // 2. Check for exact full-string match in toponym dictionary
  if (THAI_TO_EN_TOPONYMS[seg]) {
    return THAI_TO_EN_TOPONYMS[seg];
  }

  // 3. Process Administrative Affixes (e.g. "อำเภอหาดใหญ่", "จังหวัดสงขลา")
  let prefix = '';
  let suffix = '';

  for (const { regex, en, suffix: sfx } of ADMIN_PREFIX_MAP) {
    if (regex.test(seg)) {
      seg = seg.replace(regex, '').trim();
      if (en) prefix = en;
      if (sfx) suffix = sfx;
      break;
    }
  }

  // 4. Translate base name if in toponym dictionary
  const trimmedBase = seg.trim();
  if (THAI_TO_EN_TOPONYMS[trimmedBase]) {
    seg = THAI_TO_EN_TOPONYMS[trimmedBase];
  } else {
    // Check known multi-word replacements within segment
    for (const [thName, enName] of Object.entries(THAI_TO_EN_TOPONYMS)) {
      if (thName.length >= 3 && seg.includes(thName)) {
        seg = seg.replace(new RegExp(thName, 'g'), enName);
      }
    }
  }

  // Reassemble prefix + translated base + suffix
  let result = `${prefix}${seg}${suffix}`.trim();

  // Clean double spaces and normalize
  result = result.replace(/\s{2,}/g, ' ');

  // If there are still residual Thai characters, transliterate or clean up common words
  if (/[\u0E00-\u0E7F]/.test(result)) {
    result = result
      .replace(/ประเทศไทย/g, 'Thailand')
      .replace(/จังหวัด/g, 'Province')
      .replace(/อำเภอ/g, 'District')
      .replace(/ตำบล/g, 'Subdistrict')
      .replace(/หมู่บ้าน/g, 'Village')
      .replace(/ชุมชน/g, 'Community');
  }

  return result.trim();
}

/**
 * Normalizes a full formatted address string into clean, uniform English.
 * @param {string} rawAddress - Raw mixed address string (e.g. from Google Geocoder / Leaflet)
 * @param {Object} [locInfo] - Optional location object with fallback nameEn / category
 * @returns {string} Fully English-normalized address string
 */
export function formatEnglishAddress(rawAddress, locInfo = null) {
  if (!rawAddress || typeof rawAddress !== 'string') {
    if (locInfo && locInfo.nameEn) {
      return locInfo.nameEn;
    }
    return '';
  }

  // Split address by comma
  const rawSegments = rawAddress.split(',').map((s) => s.trim()).filter(Boolean);

  const normalizedSegments = [];
  const seen = new Set();

  for (const seg of rawSegments) {
    const norm = normalizeSegment(seg);
    if (!norm) continue;

    // Deduplicate identical consecutive or overlapping segments
    const lowerNorm = norm.toLowerCase();
    if (!seen.has(lowerNorm)) {
      seen.add(lowerNorm);
      normalizedSegments.push(norm);
    }
  }

  if (normalizedSegments.length === 0) {
    return locInfo && locInfo.nameEn ? locInfo.nameEn : rawAddress;
  }

  return normalizedSegments.join(', ');
}
