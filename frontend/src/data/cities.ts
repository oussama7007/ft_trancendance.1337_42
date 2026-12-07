import type { Language } from '../types';

export type City = Record<Language, string> & {
    lat: number;
    lng: number;
    radius: number;
    otherNames?: string[];
};

export interface Point {
    lat: number;
    lng: number;
}

export const CITIES: City[] = [
    { ar: 'الدار البيضاء', fr: 'Casablanca', en: 'Casablanca', lat: 33.5883, lng: -7.6114, radius: 19.1 },
    { ar: 'الرباط', fr: 'Rabat', en: 'Rabat', lat: 34.0132, lng: -6.8326, radius: 12.9 },
    { ar: 'فاس', fr: 'Fez', en: 'Fez', lat: 34.0331, lng: -5.0003, radius: 10.9, otherNames: ['Fes'] },
    { ar: 'طنجة', fr: 'Tangier', en: 'Tangier', lat: 35.7673, lng: -5.7998, radius: 10.2, otherNames: ['Tanger'] },
    { ar: 'مراكش', fr: 'Marrakech', en: 'Marrakech', lat: 31.6342, lng: -7.9999, radius: 10.0, otherNames: ['Marrakesh'] },
    { ar: 'سلا', fr: 'Salé', en: 'Salé', lat: 34.0531, lng: -6.7985, radius: 9.9 },
    { ar: 'أكادير', fr: 'Agadir', en: 'Agadir', lat: 30.4202, lng: -9.5982, radius: 8.4 },
    { ar: 'مكناس', fr: 'Meknes', en: 'Meknes', lat: 33.8935, lng: -5.5473, radius: 7.5 },
    { ar: 'وجدة', fr: 'Oujda', en: 'Oujda', lat: 34.6814, lng: -1.9086, radius: 7.3 },
    { ar: 'القنيطرة', fr: 'Kénitra', en: 'Kenitra', lat: 34.261, lng: -6.5802, radius: 6.9 },
    { ar: 'تطوان', fr: 'Tetouan', en: 'Tetouan', lat: 35.5784, lng: -5.3684, radius: 6.4 },
    { ar: 'الحسيمة', fr: 'Al Hoceïma', en: 'Al Hoceima', lat: 35.2516, lng: -3.9372, radius: 6.3 },
    { ar: 'تمارة', fr: 'Témara', en: 'Temara', lat: 33.9287, lng: -6.9066, radius: 5.9 },
    { ar: 'آسفي', fr: 'Safi', en: 'Safi', lat: 32.2994, lng: -9.2372, radius: 5.8 },
    { ar: 'المحمدية', fr: 'Mohammedia', en: 'Mohammedia', lat: 33.6861, lng: -7.383, radius: 4.8 },
    { ar: 'خريبكة', fr: 'Khouribga', en: 'Khouribga', lat: 32.8811, lng: -6.9063, radius: 4.6 },
    { ar: 'الجديدة', fr: 'El Jadida', en: 'El Jadida', lat: 33.2568, lng: -8.5088, radius: 4.6 },
    { ar: 'بني ملال', fr: 'Béni Mellal', en: 'Beni Mellal', lat: 32.3372, lng: -6.3498, radius: 4.6 },
    { ar: 'العيون', fr: 'Laâyoune', en: 'Laayoune', lat: 27.1418, lng: -13.188, radius: 4.4 },
    { ar: 'أيت ملول', fr: 'Ait Melloul', en: 'Ait Melloul', lat: 30.3416, lng: -9.5036, radius: 4.3 },
    { ar: 'الناظور', fr: 'Nador', en: 'Nador', lat: 35.1681, lng: -2.9335, radius: 4.2 },
    { ar: 'دار بوعزة', fr: 'Dar Bouazza', en: 'Dar Bouazza', lat: 33.5153, lng: -7.8168, radius: 4.1 },
    { ar: 'تازة', fr: 'Taza', en: 'Taza', lat: 34.21, lng: -4.01, radius: 4.0 },
    { ar: 'سطات', fr: 'Settat', en: 'Settat', lat: 33.001, lng: -7.6166, radius: 3.9 },
    { ar: 'برشيد', fr: 'Berrechid', en: 'Berrechid', lat: 33.2655, lng: -7.5875, radius: 3.9 },
    { ar: 'الخميسات', fr: 'Khémisset', en: 'Khemisset', lat: 33.824, lng: -6.0663, radius: 3.8 },
    { ar: 'إنزكان', fr: 'Inezgane', en: 'Inezgane', lat: 30.3554, lng: -9.5364, radius: 3.8 },
    { ar: 'القصر الكبير', fr: 'Ksar el Kebir', en: 'Ksar el-Kebir', lat: 35.0004, lng: -5.9038, radius: 3.7, otherNames: ['Ksar El Kebir'] },
    { ar: 'العرائش', fr: 'Larache', en: 'Larache', lat: 35.1932, lng: -6.1557, radius: 3.7 },
    { ar: 'كلميم', fr: 'Guelmim', en: 'Guelmim', lat: 28.987, lng: -10.0574, radius: 3.6 },
    { ar: 'خنيفرة', fr: 'Khénifra', en: 'Khenifra', lat: 32.9349, lng: -5.6617, radius: 3.6 },
    { ar: 'بركان', fr: 'Berkane', en: 'Berkane', lat: 34.92, lng: -2.32, radius: 3.5 },
    { ar: 'تاوريرت', fr: 'Taourirt', en: 'Taourirt', lat: 34.4073, lng: -2.8973, radius: 3.4 },
    { ar: 'بوسكورة', fr: 'Bouskoura', en: 'Bouskoura', lat: 33.4498, lng: -7.6524, radius: 3.4 },
    { ar: 'الفقيه بن صالح', fr: 'Fquih Ben Salah', en: 'Fquih Ben Salah', lat: 32.5021, lng: -6.6877, radius: 3.3, otherNames: ['Al Fqih Ben Çalah'] },
    { ar: 'الداخلة', fr: 'Dakhla', en: 'Dakhla', lat: 23.6848, lng: -15.958, radius: 3.3 },
    { ar: 'وادي زم', fr: 'Oued Zem', en: 'Oued Zem', lat: 32.8627, lng: -6.5736, radius: 3.2 },
    { ar: 'قلعة السراغنة', fr: 'El Kelaa des Srarhna', en: 'El Kelaa des Srarhna', lat: 32.0512, lng: -7.4108, radius: 3.2 },
    { ar: 'سيدي سليمان', fr: 'Sidi Slimane', en: 'Sidi Slimane', lat: 34.2648, lng: -5.926, radius: 3.2 },
    { ar: 'الرشيدية', fr: 'Errachidia', en: 'Errachidia', lat: 31.9314, lng: -4.4266, radius: 3.2 },
    { ar: 'جرسيف', fr: 'Guercif', en: 'Guercif', lat: 34.2257, lng: -3.3536, radius: 3.2 },
    { ar: 'أولاد تايمة', fr: 'Oulad Teïma', en: 'Oulad Teima', lat: 30.3947, lng: -9.209, radius: 3.1 },
    { ar: 'ابن جرير', fr: 'Ben Guerir', en: 'Ben Guerir', lat: 32.2409, lng: -7.954, radius: 3.1 },
    { ar: 'ويسلان', fr: 'Ouislane', en: 'Ouislane', lat: 33.9141, lng: -5.4897, radius: 3.1 },
    { ar: 'تيفلت', fr: 'Tiflet', en: 'Tiflet', lat: 33.8947, lng: -6.3065, radius: 3.1 },
    { ar: 'القليعة', fr: 'Lqliaa', en: 'Lqliaa', lat: 30.2976, lng: -9.466, radius: 3.0, otherNames: ['Lqoliaa'] },
    { ar: 'تارودانت', fr: 'Taroudant', en: 'Taroudant', lat: 30.4703, lng: -8.877, radius: 3 },
    { ar: 'صفرو', fr: 'Séfrou', en: 'Sefrou', lat: 33.8319, lng: -4.828, radius: 3 },
    { ar: 'الصويرة', fr: 'Essaouira', en: 'Essaouira', lat: 31.5125, lng: -9.77, radius: 3 },
    { ar: 'الفنيدق', fr: 'Fnideq', en: 'Fnideq', lat: 35.8491, lng: -5.3575, radius: 3, otherNames: ['Fnidek'] },
    { ar: 'سيدي قاسم', fr: 'Sidi Kacem', en: 'Sidi Kacem', lat: 34.2215, lng: -5.7077, radius: 3 },
    { ar: 'تزنيت', fr: 'Tiznit', en: 'Tiznit', lat: 29.6974, lng: -9.7316, radius: 3 },
    { ar: 'طانطان', fr: 'Tan-Tan', en: 'Tan-Tan', lat: 28.438, lng: -11.1032, radius: 3 },
    { ar: 'ورزازات', fr: 'Ouarzazate', en: 'Ouarzazate', lat: 30.9189, lng: -6.8934, radius: 3 },
    { ar: 'سوق أربعاء الغرب', fr: 'Souk El Arbaa', en: 'Souk El Arbaa', lat: 34.6847, lng: -6.0034, radius: 3 },
    { ar: 'اليوسفية', fr: 'Youssoufia', en: 'Youssoufia', lat: 32.2463, lng: -8.5294, radius: 3 },
    { ar: 'إفران', fr: 'Ifrane', en: 'Ifrane', lat: 33.5267, lng: -5.1102, radius: 3 },
    { ar: 'الهراويين', fr: 'Lahraouyine', en: 'Lahraouyine', lat: 33.5414, lng: -7.5285, radius: 3 },
    { ar: 'مرتيل', fr: 'Martil', en: 'Martil', lat: 35.6166, lng: -5.2752, radius: 3 },
    { ar: 'عين حرودة', fr: 'Aïn Harrouda', en: 'Aïn Harrouda', lat: 33.6374, lng: -7.4497, radius: 3 },
    { ar: 'سوق السبت أولاد النمة', fr: 'Souk Sebt Oulad Nemma', en: 'Souk Sebt Oulad Nemma', lat: 32.2973, lng: -6.703, radius: 3, otherNames: ['Souq Sebt Oulad Nemma'] },
    { ar: 'الصخيرات', fr: 'Skhirate', en: 'Skhirat', lat: 33.8527, lng: -7.0317, radius: 3 },
    { ar: 'وزان', fr: 'Ouezzane', en: 'Ouazzane', lat: 34.7958, lng: -5.5785, radius: 3 },
    { ar: 'بن سليمان', fr: 'Benslimane', en: 'Benslimane', lat: 33.616, lng: -7.1215, radius: 3 },
    { ar: 'بني انصار', fr: 'Beni Ensar', en: 'Beni Ansar', lat: 35.26, lng: -2.93, radius: 3, otherNames: ['Beni Enzar'] },
    { ar: 'المضيق', fr: "M'diq", en: "M'diq", lat: 35.6831, lng: -5.3287, radius: 3, otherNames: ['Mdiq'] },
    { ar: 'سيدي بنور', fr: 'Sidi Bennour', en: 'Sidi Bennour', lat: 32.6524, lng: -8.4277, radius: 3 },
    { ar: 'ميدلت', fr: 'Midelt', en: 'Midelt', lat: 32.6852, lng: -4.7451, radius: 3 },
    { ar: 'أزرو', fr: 'Azrou', en: 'Azrou', lat: 33.4344, lng: -5.2213, radius: 3 },
    { ar: 'الدراركة', fr: 'Drargua', en: 'Drargua', lat: 30.3773, lng: -9.4734, radius: 3, otherNames: ['My Drarga'] },
    { ar: 'عين العودة', fr: 'Ain Aouda', en: 'Ain Aouda', lat: 33.8033, lng: -6.7946, radius: 3, otherNames: ['Ain El Aouda'] },
    { ar: 'الدروة', fr: 'Deroua', en: 'Deroua', lat: 33.3749, lng: -7.5356, radius: 3, otherNames: ['Ad Darwa'] },
    { ar: 'العروي', fr: 'Al Aroui', en: 'Al Aroui', lat: 35.0109, lng: -3.0094, radius: 3, otherNames: ['Al Aaroui'] },
    { ar: 'قصبة تادلة', fr: 'Kasba Tadla', en: 'Kasba Tadla', lat: 32.5977, lng: -6.2684, radius: 3 },
    { ar: 'أبي الجعد', fr: 'Boujad', en: 'Boujad', lat: 32.7713, lng: -6.3923, radius: 3, otherNames: ['Bejaâd'] },
    { ar: 'سيدي الطيبي', fr: 'Sidi Taibi', en: 'Sidi Taibi', lat: 34.187, lng: -6.6818, radius: 3 },
    { ar: 'جرادة', fr: 'Jerada', en: 'Jerada', lat: 34.31, lng: -2.16, radius: 3 },
    { ar: 'شفشاون', fr: 'Chefchaouen', en: 'Chefchaouen', lat: 35.1688, lng: -5.2636, radius: 3 },
    { ar: 'مريرت', fr: 'Mrirt', en: 'Mrirt', lat: 33.1643, lng: -5.5672, radius: 3 },
    { ar: 'تنغير', fr: 'Tinghir', en: 'Tinghir', lat: 31.5147, lng: -5.5328, radius: 3 },
    { ar: 'العيون الشرقية', fr: 'El Aïoun Sidi Mellouk', en: 'El Aioun Sidi Mellouk', lat: 34.5832, lng: -2.5061, radius: 3, otherNames: ['El Aïoun'] },
    { ar: 'أزمور', fr: 'Azemmour', en: 'Azemmour', lat: 33.2895, lng: -8.3425, radius: 3 },
    { ar: 'زاكورة', fr: 'Zagora', en: 'Zagora', lat: 30.3324, lng: -5.8384, radius: 3 },
    { ar: 'آيت أورير', fr: 'Aït Ourir', en: 'Ait Ourir', lat: 31.5652, lng: -7.6616, radius: 3 },
    { ar: 'بوجدور', fr: 'Boujdour', en: 'Boujdour', lat: 26.1307, lng: -14.4851, radius: 3 },
    { ar: 'أزيلال', fr: 'Azilal', en: 'Azilal', lat: 31.9616, lng: -6.5711, radius: 3 },
    { ar: 'السمارة', fr: 'Es-Semara', en: 'Smara', lat: 26.7384, lng: -11.6719, radius: 3 },
    { ar: 'سيدي يحيى الغرب', fr: 'Sidi Yahya El Gharb', en: 'Sidi Yahya El Gharb', lat: 34.3049, lng: -6.304, radius: 3, otherNames: ['Sidi Yahia El Gharb'] },
    { ar: 'تاونات', fr: 'Taounate', en: 'Taounate', lat: 34.5366, lng: -4.6401, radius: 3 },
    { ar: 'بوزنيقة', fr: 'Bouznika', en: 'Bouznika', lat: 33.7894, lng: -7.1597, radius: 3 },
    { ar: 'حد السوالم', fr: 'Had Soualem', en: 'Had Soualem', lat: 33.4197, lng: -7.8524, radius: 3 },
    { ar: 'إمزورن', fr: 'Imzouren', en: 'Imzouren', lat: 35.1464, lng: -3.8506, radius: 3 },
    { ar: 'زايو', fr: 'Zaïo', en: 'Zaio', lat: 34.9428, lng: -2.7329, radius: 3 },
    { ar: 'أورير', fr: 'Aourir', en: 'Aourir', lat: 30.4924, lng: -9.6355, radius: 3 },
    { ar: 'الحاجب', fr: 'El Hajeb', en: 'El Hajeb', lat: 33.6879, lng: -5.371, radius: 3 },
    { ar: 'أزغنغان', fr: 'Zeghanghane', en: 'Zeghanghane', lat: 35.1556, lng: -3.0024, radius: 3 },
    { ar: 'ابن أحمد', fr: 'Ben Ahmed', en: 'Ben Ahmed', lat: 33.0663, lng: -7.2416, radius: 3 },
    { ar: 'تيط مليل', fr: 'Tit Mellil', en: 'Tit Mellil', lat: 33.5581, lng: -7.4865, radius: 3 },
    { ar: 'مشرع بلقصيري', fr: 'Mechraa Bel Ksiri', en: 'Mechraa Bel Ksiri', lat: 34.5737, lng: -5.9558, radius: 3 },
    { ar: 'أصيلة', fr: 'Assilah', en: 'Asilah', lat: 35.4652, lng: -6.0342, radius: 3 },
    { ar: 'العطاوية', fr: 'El Attaouia', en: 'El Attaouia', lat: 31.8353, lng: -7.3143, radius: 3, otherNames: ['Laâttaouia'] },
    { ar: 'دمنات', fr: 'Demnate', en: 'Demnate', lat: 31.7344, lng: -7.005, radius: 3 },
    { ar: 'أرفود', fr: 'Arfoud', en: 'Erfoud', lat: 31.4353, lng: -4.2326, radius: 3 },
    { ar: 'بوعرفة', fr: 'Bou Arfa', en: 'Bouarfa', lat: 32.5338, lng: -1.9621, radius: 3 },
    { ar: 'جرف الملحة', fr: 'Jorf El Melha', en: 'Jorf El Melha', lat: 34.4916, lng: -5.5085, radius: 3, otherNames: ['Souk et Tnine Jorf el Mellah'] },
    { ar: 'المهدية', fr: 'Mehdya', en: 'Mehdya', lat: 34.256, lng: -6.6734, radius: 3 },
    { ar: 'عين تاوجطات', fr: 'Ain Taoujdate', en: 'Ain Taoujdate', lat: 33.9357, lng: -5.2133, radius: 3, otherNames: ['Aïn Taoujdat'] },
    { ar: 'تامسنا', fr: 'Tamesna', en: 'Tamesna', lat: 33.8181, lng: -6.9166, radius: 3 },
    { ar: 'شيشاوة', fr: 'Chichaoua', en: 'Chichaoua', lat: 31.5435, lng: -8.7628, radius: 3 },
    { ar: 'تاهلة', fr: 'Tahla', en: 'Tahla', lat: 34.0496, lng: -4.4216, radius: 3 },
    { ar: 'المرسى', fr: 'El Marsa', en: 'El Marsa', lat: 27.0961, lng: -13.4158, radius: 3 },
    { ar: 'سبع عيون', fr: 'Sabaa Aiyoun', en: 'Sabaa Aiyoun', lat: 33.9033, lng: -5.3687, radius: 3 },
    { ar: 'الريش', fr: 'Rich', en: 'Rich', lat: 32.2564, lng: -4.5015, radius: 3 },
    { ar: 'ميسور', fr: 'Missour', en: 'Missour', lat: 33.0489, lng: -3.9895, radius: 3 },
    { ar: 'زاوية الشيخ', fr: 'Zaouiat Cheikh', en: 'Zaouiat Cheikh', lat: 32.6444, lng: -5.9183, radius: 3, otherNames: ['Zawyat ech Cheïkh'] },
    { ar: 'بوقنادل', fr: 'Bouknadel', en: 'Bouknadel', lat: 34.1185, lng: -6.7389, radius: 3 },
    { ar: 'عين عتيق', fr: 'Aïn Attig', en: 'Aïn Attig', lat: 33.8876, lng: -6.9681, radius: 3 },
    { ar: 'تامنصورت', fr: 'Tamansourt', en: 'Tamansourt', lat: 31.755, lng: -8.11, radius: 3 },
    { ar: 'الشماعية', fr: 'Chemaia', en: 'Chemaia', lat: 32.081, lng: -8.6246, radius: 3, otherNames: ['Echemmaia Est'] },
    { ar: 'أولاد برحيل', fr: 'Oulad Barhil', en: 'Oulad Barhil', lat: 30.6404, lng: -8.4688, radius: 3 },
    { ar: 'البئر الجديد', fr: 'Bir Jdid', en: 'Bir Jdid', lat: 33.3736, lng: -7.9946, radius: 3 },
    { ar: 'أولاد عياد', fr: 'Oulad Ayad', en: 'Oulad Ayad', lat: 32.2, lng: -6.8, radius: 3 },
    { ar: 'كزناية', fr: 'Gueznaia', en: 'Gueznaia', lat: 35.7021, lng: -5.8904, radius: 3 },
    { ar: 'مديونة', fr: 'Mediouna', en: 'Mediouna', lat: 33.4516, lng: -7.5199, radius: 3 },
    { ar: 'الريصاني', fr: 'Rissani', en: 'Rissani', lat: 31.2824, lng: -4.2654, radius: 3, otherNames: ['Moulay Ali Cherif'] },
    { ar: 'سيدي إفني', fr: 'Sidi Ifni', en: 'Sidi Ifni', lat: 29.3798, lng: -10.173, radius: 3 },
    { ar: 'سلوان', fr: 'Selouane', en: 'Selouane', lat: 35.0731, lng: -2.9423, radius: 3 },
    { ar: 'أزلا', fr: 'Azla', en: 'Azla', lat: 35.553, lng: -5.2447, radius: 3 },
    { ar: 'الكارة', fr: 'El Gara', en: 'El Gara', lat: 33.2773, lng: -7.2324, radius: 3 },
    { ar: 'إمنتانوت', fr: 'Imintanoute', en: 'Imintanoute', lat: 31.1721, lng: -8.8473, radius: 3, otherNames: ['Imi-n-Tanout'] },
    { ar: 'ستي فاطمة', fr: 'Sti Fadma', en: 'Sti Fadma', lat: 31.2251, lng: -7.6775, radius: 3, otherNames: ['Setti Fatma'] },
    { ar: 'القصيبة', fr: 'El Ksiba', en: 'El Ksiba', lat: 32.5729, lng: -6.0195, radius: 3 },
    { ar: 'المنصورية', fr: 'El Mansouria', en: 'El Mansouria', lat: 33.7464, lng: -7.3019, radius: 3 },
    { ar: 'أحفير', fr: 'Ahfir', en: 'Ahfir', lat: 34.9537, lng: -2.1003, radius: 3 },
    { ar: 'البروج', fr: 'El Borouj', en: 'El Borouj', lat: 32.5047, lng: -7.1924, radius: 3, otherNames: ['Al Brouj'] },
    { ar: 'إيموزار كندر', fr: 'Imouzzer Kandar', en: 'Imouzzer Kandar', lat: 33.7287, lng: -5.0109, radius: 3 },
    { ar: 'قرية با محمد', fr: 'Karia Ba Mohamed', en: 'Karia Ba Mohamed', lat: 34.3709, lng: -5.2138, radius: 3 },
    { ar: 'طاطا', fr: 'Tata', en: 'Tata', lat: 29.7441, lng: -7.973, radius: 3 },
    { ar: 'سبت جزولة', fr: 'Sebt Gzoula', en: 'Sebt Gzoula', lat: 32.1078, lng: -9.0837, radius: 3 },
    { ar: 'بني بوعياش', fr: 'Bni Bouayach', en: 'Bni Bouayach', lat: 35.1051, lng: -3.8403, radius: 3 },
    { ar: 'ولماس', fr: 'Oulmès', en: 'Oulmes', lat: 33.4258, lng: -6.0014, radius: 3 },
    { ar: 'أولوز', fr: 'Aoulouz', en: 'Aoulouz', lat: 30.6731, lng: -8.1809, radius: 3 },
    { ar: 'أسني', fr: 'Asni', en: 'Asni', lat: 31.2465, lng: -7.9789, radius: 3 },
    { ar: 'قلعة مكونة', fr: "Kelaat-M'Gouna", en: "Kalaat M'Gouna", lat: 31.2457, lng: -6.1326, radius: 3, otherNames: ['Kelaat Mgouna'] },
    { ar: 'رباط الخير', fr: 'Ribat Al Khayr', en: 'Ribat Al Khayr', lat: 33.8152, lng: -4.4072, radius: 3 },
    { ar: 'أكوراي', fr: 'Agouraï', en: 'Agourai', lat: 33.63, lng: -5.58, radius: 3 },
    { ar: 'تملالت', fr: 'Tamallalt', en: 'Tamallalt', lat: 31.819, lng: -7.5145, radius: 3 },
    { ar: 'كلميمة', fr: 'Goulmima', en: 'Goulmima', lat: 31.6923, lng: -4.9526, radius: 3 },
    { ar: 'أوطاط الحاج', fr: 'Outat El Haj', en: 'Outat El Haj', lat: 33.345, lng: -3.7039, radius: 3, otherNames: ['Outat Oulad Al Haj'] },
    { ar: 'عين بني مطهر', fr: 'Aïn Beni Mathar', en: 'Aïn Beni Mathar', lat: 34.0097, lng: -2.0324, radius: 3 },
    { ar: 'بوجنيبة', fr: 'Boujniba', en: 'Boujniba', lat: 32.9005, lng: -6.7746, radius: 3 },
    { ar: 'مرس الخير', fr: 'Mers El Kheir', en: 'Mers El Kheir', lat: 33.8626, lng: -6.9296, radius: 3 },
    { ar: 'سيدي علال البحراوي', fr: 'Sidi Allal El Bahraoui', en: 'Sidi Allal El Bahraoui', lat: 34.0077, lng: -6.5308, radius: 3 },
    { ar: 'للا ميمونة', fr: 'Lalla Mimouna', en: 'Lalla Mimouna', lat: 34.8461, lng: -6.0664, radius: 3 },
    { ar: 'بومية', fr: 'Boumia', en: 'Boumia', lat: 32.7236, lng: -5.1025, radius: 3 },
    { ar: 'ميضار', fr: 'Midar', en: 'Midar', lat: 34.9402, lng: -3.5331, radius: 3 },
    { ar: 'الدريوش', fr: 'Driouch', en: 'Driouch', lat: 34.977, lng: -3.379, radius: 3 },
    { ar: 'آسا', fr: 'Assa', en: 'Assa', lat: 28.6099, lng: -9.4299, radius: 3 },
    { ar: 'أمزميز', fr: 'Amizmiz', en: 'Amizmiz', lat: 31.2167, lng: -8.2318, radius: 3 },
    { ar: 'بن الطيب', fr: 'Ben Taieb', en: 'Ben Taieb', lat: 35.0443, lng: -3.4542, radius: 3 },
    { ar: 'بويزكارن', fr: 'Bou Izakarn', en: 'Bou Izakarn', lat: 29.1771, lng: -9.7118, radius: 3 },
    { ar: 'أولاد الطيب', fr: 'Ouled Tayeb', en: 'Oulad Tayeb', lat: 33.9463, lng: -4.9951, radius: 3 },
    { ar: 'أكلموس', fr: 'Aguelmous', en: 'Aguelmous', lat: 33.1614, lng: -5.8463, radius: 3 },
    { ar: 'سيدي المختار', fr: 'Sidi Lmokhtar', en: 'Sidi Lmokhtar', lat: 31.5774, lng: -9.0158, radius: 3 },
    { ar: 'تارجيست', fr: 'Targuist', en: 'Targuist', lat: 34.9377, lng: -4.3186, radius: 3 },
    { ar: 'الزمامرة', fr: 'Zemamra', en: 'Zemamra', lat: 32.6229, lng: -8.7023, radius: 3 },
    { ar: 'أولاد فرج', fr: 'Oulad Frej', en: 'Oulad Frej', lat: 32.9596, lng: -8.2274, radius: 3 },
    { ar: 'أفورار', fr: 'Afourer', en: 'Afourer', lat: 32.2072, lng: -6.5382, radius: 3 },
    { ar: 'البهاليل', fr: 'Bhalil', en: 'Bhalil', lat: 33.8519, lng: -4.8723, radius: 3 },
    { ar: 'بوفكران', fr: 'Bou Fekrane', en: 'Bou Fekrane', lat: 33.761, lng: -5.4875, radius: 3 },
    { ar: 'سيدي الزوين', fr: 'Sidi Zouine', en: 'Sidi Zouine', lat: 31.6691, lng: -8.3454, radius: 3 },
    { ar: 'الزاك', fr: 'Zag', en: 'Zag', lat: 28.0221, lng: -9.294, radius: 3 },
    { ar: 'المنزل', fr: 'El Menzel', en: 'El Menzel', lat: 33.8376, lng: -4.5447, radius: 3 },
    { ar: 'مولاي عبد الله', fr: 'Moulay Abdallah', en: 'Moulay Abdallah', lat: 33.1966, lng: -8.5881, radius: 3 },
    { ar: 'بومالن دادس', fr: 'Boumalne Dades', en: 'Boumalne Dades', lat: 31.3799, lng: -5.9882, radius: 3 },
    { ar: 'الكردان', fr: 'El Guerdane', en: 'El Guerdane', lat: 30.3776, lng: -9.02, radius: 3 },
    { ar: 'الجرف', fr: 'Jorf', en: 'Jorf', lat: 31.4944, lng: -4.406, radius: 3 },
    { ar: 'الرماني', fr: 'Rommani', en: 'Rommani', lat: 33.5284, lng: -6.6035, radius: 3, otherNames: ['Ar Rommani'] },
    { ar: 'تحناوت', fr: 'Tahannaout', en: 'Tahannaout', lat: 31.3524, lng: -7.9501, radius: 3, otherNames: ['Tahannout'] },
    { ar: 'مولاي إدريس زرهون', fr: 'Moulay Driss Zerhoun', en: 'Moulay Idriss Zerhoun', lat: 34.0555, lng: -5.5213, radius: 3 },
    { ar: 'دار ولد زيدوح', fr: 'Dar Oulad Zidouh', en: 'Dar Oulad Zidouh', lat: 32.3125, lng: -6.9049, radius: 3, otherNames: ['Dar Ould Zidouh'] },
    { ar: 'فكيك', fr: 'Figuig', en: 'Figuig', lat: 32.1089, lng: -1.2286, radius: 3 },
    { ar: 'بوذنيب', fr: 'Boudnib', en: 'Boudenib', lat: 31.9523, lng: -3.606, radius: 3 },
    { ar: 'جمعة سحيم', fr: 'Jemaat Shaim', en: 'Jemaat Shaim', lat: 32.3469, lng: -8.8425, radius: 3, otherNames: ['Jamaat Shaim'] },
    { ar: 'تيسة', fr: 'Tissa', en: 'Tissa', lat: 34.2879, lng: -4.6637, radius: 3 },
    { ar: 'محيرس', fr: 'Mehaires', en: 'Meharrize', lat: 26.1476, lng: -11.0693, radius: 3 },
    { ar: 'بني درار', fr: 'Bni Drar', en: 'Bni Drar', lat: 34.8601, lng: -1.9898, radius: 3 },
    { ar: 'أولاد مبارك', fr: 'Oulad Embarek', en: 'Oulad Embarek', lat: 32.2716, lng: -6.4497, radius: 3 },
    { ar: 'أكدز', fr: 'Agdz', en: 'Agdz', lat: 30.6936, lng: -6.4463, radius: 3 },
    { ar: 'حطان', fr: 'Hattane', en: 'Hattane', lat: 32.8409, lng: -6.8003, radius: 3 },
    { ar: 'تمنار', fr: 'Tamanar', en: 'Tamanar', lat: 31.0009, lng: -9.678, radius: 3 },
    { ar: 'واد أمليل', fr: 'Oued Amlil', en: 'Oued Amlil', lat: 34.2, lng: -4.28, radius: 3 },
    { ar: 'سبت بني كرفط', fr: 'Sebt Bni Garfett', en: 'Sebt Bni Garfett', lat: 35.258, lng: -5.8333, radius: 3 },
    { ar: 'الخنيشات', fr: 'Khenichet', en: 'Khenichet', lat: 34.4404, lng: -5.6788, radius: 3, otherNames: ['Khenichet-sur Ouerrha'] },
    { ar: 'عين الشقف', fr: 'Ain Cheggag', en: 'Aïn Cheggag', lat: 33.8929, lng: -5.037, radius: 3 },
    { ar: 'سيدي رحال', fr: 'Sidi Rahhal', en: 'Sidi Rahhal', lat: 31.6503, lng: -7.4729, radius: 3 },
    { ar: 'أكليم', fr: 'Aklim', en: 'Aklim', lat: 34.92, lng: -2.43, radius: 3 },
    { ar: 'وادي لو', fr: 'Oued Laou', en: 'Oued Laou', lat: 35.4484, lng: -5.0963, radius: 3 },
    { ar: 'واويزغت', fr: 'Ouaouizeght', en: 'Ouaouizeght', lat: 32.1587, lng: -6.3541, radius: 3 },
    { ar: 'سيدي بوعثمان', fr: 'Sidi Bou Othmane', en: 'Sidi Bou Othmane', lat: 31.9023, lng: -7.9417, radius: 3 },
    { ar: 'امحاميد الغزلان', fr: "M'Hamid El Ghizlane", en: "M'Hamid El Ghizlane", lat: 29.82, lng: -5.72, radius: 3, otherNames: ['Mhamid'] },
    { ar: 'تمصلوحت', fr: 'Tameslohte', en: 'Tameslouht', lat: 31.4947, lng: -8.0977, radius: 3 },
    { ar: 'تالسينت', fr: 'Talsint', en: 'Talsint', lat: 32.536, lng: -3.4414, radius: 3 },
    { ar: 'فم زكيد', fr: 'Foum Zguid', en: 'Foum Zguid', lat: 30.0879, lng: -6.8712, radius: 3 },
    { ar: 'تنجداد', fr: 'Tinejdad', en: 'Tinejdad', lat: 31.5076, lng: -5.0329, radius: 3, otherNames: ['Tinajdad'] },
    { ar: 'المعازيز', fr: 'Maâziz', en: 'Maaziz', lat: 33.6707, lng: -6.3161, radius: 3, otherNames: ['Al M’aziz'] },
    { ar: 'تيغسالين', fr: 'Tighassaline', en: 'Tighassaline', lat: 32.7822, lng: -5.6528, radius: 3, otherNames: ['Tirhassaline'] },
    { ar: 'السعيدية', fr: 'Saïdia', en: 'Saïdia', lat: 35.0819, lng: -2.229, radius: 3, otherNames: ['Saidia'] },
    { ar: 'تندرارة', fr: 'Tendrara', en: 'Tendrara', lat: 33.0496, lng: -2.0002, radius: 3 },
    { ar: 'القباب', fr: 'El Kbab', en: 'Al Qbab', lat: 32.7412, lng: -5.5199, radius: 3 },
    { ar: 'تونفيت', fr: 'Tounfite', en: 'Tounfit', lat: 32.4695, lng: -5.2451, radius: 3 },
    { ar: 'أحد كورت', fr: 'Had Kourt', en: 'Had Kourt', lat: 34.6159, lng: -5.7404, radius: 3 },
    { ar: 'الوليدية', fr: 'Oualidia', en: 'Oualidia', lat: 32.7337, lng: -9.0306, radius: 3 },
    { ar: 'رأس الماء', fr: 'Ras el Ma', en: 'Ras Kebdana', lat: 35.1407, lng: -2.4245, radius: 3 },
    { ar: 'مولاي بوسلهام', fr: 'Moulay Bousselham', en: 'Moulay Bousselham', lat: 34.8816, lng: -6.2946, radius: 3 },
    { ar: 'ملقى الويدان', fr: 'Melqa el Ouidane', en: 'Melqa el Ouidane', lat: 34.5596, lng: -3.0232, radius: 3 },
    { ar: 'تازناخت', fr: 'Tazenakht', en: 'Tazenakht', lat: 30.5784, lng: -7.2034, radius: 3, otherNames: ['Taznakht'] },
    { ar: 'عين عائشة', fr: 'Ain Aicha', en: 'Ain Aicha', lat: 34.461, lng: -4.6903, radius: 3 },
    { ar: 'بولمان', fr: 'Boulemane', en: 'Boulemane', lat: 33.3638, lng: -4.729, radius: 3 },
    { ar: 'أقا', fr: 'Akka', en: 'Akka', lat: 29.3891, lng: -8.2549, radius: 3 },
    { ar: 'أغبالة', fr: 'Aghbala', en: 'Aghbala', lat: 32.4808, lng: -5.6429, radius: 3 },
    { ar: 'تالوين', fr: 'Taliouine', en: 'Taliouine', lat: 30.5292, lng: -7.9126, radius: 3 },
    { ar: 'دار الكداري', fr: 'Dar Gueddari', en: 'Dar Gueddari', lat: 34.4212, lng: -6.091, radius: 3, otherNames: ['Douar el Caïd el Gueddari'] },
    { ar: 'غفساي', fr: 'Ghafsaï', en: 'Ghafsaï', lat: 34.628, lng: -4.9127, radius: 3 },
    { ar: 'تافراوت', fr: 'Tafraout', en: 'Tafraout', lat: 29.7245, lng: -8.9747, radius: 3 },
    { ar: 'خميس الساحل', fr: 'Khemis Sahel', en: 'Khemis Sahel', lat: 35.2534, lng: -6.0796, radius: 3 },
    { ar: 'كلتة زمور', fr: 'Gueltat Zemmour', en: 'Gueltat Zemmour', lat: 25.1428, lng: -12.3717, radius: 3 },
    { ar: 'إيتزر', fr: 'Itzer', en: 'Itzer', lat: 32.8783, lng: -5.0515, radius: 3 },
    { ar: 'كرامة', fr: 'Gourrama', en: 'Gourrama', lat: 32.3402, lng: -4.0735, radius: 3 },
    { ar: 'سيدي اسماعيل', fr: 'Sidi Smail', en: 'Sidi Smail', lat: 32.8246, lng: -8.5112, radius: 3, otherNames: ['Sidi Smai’il'] },
    { ar: 'قرية أركمان', fr: 'Kariat Arkmane', en: 'Kariat Arkmane', lat: 35.1071, lng: -2.7469, radius: 3 },
    { ar: 'صخور الرحامنة', fr: 'Skhour Rehamna', en: 'Skhour Rehamna', lat: 32.4824, lng: -7.9153, radius: 3 },
    { ar: 'أوسرد', fr: 'Aousserd', en: 'Aousserd', lat: 22.554, lng: -14.33, radius: 3 },
    { ar: 'أجدير', fr: 'Ajdir', en: 'Ajdir', lat: 35.1954, lng: -3.9117, radius: 3 },
    { ar: 'طرفاية', fr: 'Tarfaya', en: 'Tarfaya', lat: 27.9392, lng: -12.926, radius: 3 },
    { ar: 'عين اللوح', fr: 'Ain Leuh', en: 'Aïn Leuh', lat: 33.2898, lng: -5.3386, radius: 3 },
    { ar: 'دبدو', fr: 'Debdou', en: 'Debdou', lat: 33.9823, lng: -3.0426, radius: 3 },
    { ar: 'سيدي علال التازي', fr: 'Sidi Allal Tazi', en: 'Sidi Allal Tazi', lat: 34.5226, lng: -6.322, radius: 3 },
    { ar: 'تغازوت', fr: 'Taghazout', en: 'Taghazout', lat: 30.544, lng: -9.707, radius: 3 },
    { ar: 'تيزضوضين', fr: 'Tiztoutine', en: 'Tiztoutine', lat: 34.9716, lng: -3.1527, radius: 3 },
    { ar: 'ألنيف', fr: 'Alnif', en: 'Alnif', lat: 31.1141, lng: -5.1715, radius: 3 },
    { ar: 'سيدي جابر', fr: 'Sidi Jaber', en: 'Sidi Jaber', lat: 32.3895, lng: -6.421, radius: 3 },
    { ar: 'ميرلفت', fr: 'Mirleft', en: 'Mirleft', lat: 29.5783, lng: -10.0325, radius: 3 },
    { ar: 'مولاي يعقوب', fr: 'Moulay Yacoub', en: 'Moulay Yacoub', lat: 34.0879, lng: -5.1817, radius: 3 },
    { ar: 'الكركرات', fr: 'Guerguerat', en: 'Guerguerat', lat: 21.4271, lng: -16.9599, radius: 3 },
    { ar: 'مرزوكة', fr: 'Merzouga', en: 'Merzouga', lat: 31.0802, lng: -4.0134, radius: 3 },
];

const simplify = (text: string) =>
    text.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export const searchCities = (query: string): City[] => {
    const value = simplify(query);
    if (!value) {
        return CITIES;
    }

    const rank = (city: City) => {
        const names = [city.ar, city.fr, city.en, ...(city.otherNames ?? [])].map(simplify);
        if (names.some((name) => name === value)) return 0;
        if (names.some((name) => name.startsWith(value))) return 1;
        if (names.some((name) => name.includes(value))) return 2;
        return -1;
    };

    return CITIES
        .map((city) => ({ city, score: rank(city) }))
        .filter(({ score }) => score >= 0)
        .sort((a, b) => a.score - b.score)
        .map(({ city }) => city);
};

export const findCity = (query: string): City | undefined =>
    query.trim() ? searchCities(query)[0] : undefined;

const KM_PER_DEGREE = 111.2;
const MAX_REACH = 1.5;

const distanceKm = (from: Point, to: Point) => {
    const x = (to.lng - from.lng) * Math.cos((from.lat * Math.PI) / 180);
    const y = to.lat - from.lat;
    return Math.hypot(x, y) * KM_PER_DEGREE;
};

const closestCity = (point: Point, size: (city: City) => number) => {
    let best = CITIES[0];
    for (const city of CITIES) {
        if (distanceKm(point, city) / size(city) < distanceKm(point, best) / size(best)) {
            best = city;
        }
    }
    return best;
};

export const cityAt = (point: Point) => closestCity(point, (city) => city.radius);

export const isInCity = (city: City, point: Point) => {
    const isClosest = cityAt(point) === city || closestCity(point, () => 1) === city;
    return isClosest && distanceKm(point, city) <= city.radius * MAX_REACH;
};
