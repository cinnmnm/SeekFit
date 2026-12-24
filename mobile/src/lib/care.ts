/** Laundry symbols from the original SeekFit. */
export const CARE: { group: string; items: { label: string; image: number }[] }[] = [
  { group: 'Washing', items: [
    { label: 'Wash at 30°C', image: require('../../assets/care/wash30.png') }, { label: 'Wash at 40°C', image: require('../../assets/care/wash40.png') },
    { label: 'Wash at 50°C', image: require('../../assets/care/wash50.png') }, { label: 'Wash at 60°C', image: require('../../assets/care/wash60.png') },
    { label: 'Wash at 70°C', image: require('../../assets/care/wash70.png') }, { label: 'Wash at 80°C', image: require('../../assets/care/wash80.png') },
    { label: 'Wash at 90°C', image: require('../../assets/care/wash90.png') }, { label: 'Hand wash', image: require('../../assets/care/handwash.png') },
    { label: 'Do not wash', image: require('../../assets/care/wash0.png') }] },
  { group: 'Bleaching', items: [
    { label: 'Bleaching allowed', image: require('../../assets/care/triangle1.png') }, { label: 'Do not bleach', image: require('../../assets/care/triangle2.png') },
    { label: 'Chlorine bleach allowed', image: require('../../assets/care/triangle3.png') }, { label: 'Non-chlorine bleach only', image: require('../../assets/care/triangle4.png') }] },
  { group: 'Drying', items: [
    { label: 'Tumble dry', image: require('../../assets/care/tumble0.png') }, { label: 'Tumble dry, low', image: require('../../assets/care/tumble1.png') },
    { label: 'Tumble dry, normal', image: require('../../assets/care/tumble2.png') }, { label: 'Do not tumble dry', image: require('../../assets/care/tumble3.png') },
    { label: 'Dry', image: require('../../assets/care/dry0.png') }, { label: 'Line dry', image: require('../../assets/care/dry5.png') },
    { label: 'Dry flat', image: require('../../assets/care/dry1.png') }, { label: 'Drip dry', image: require('../../assets/care/dry3.png') },
    { label: 'Dry in the shade', image: require('../../assets/care/dry6.png') }, { label: 'Line dry in the shade', image: require('../../assets/care/dry7.png') },
    { label: 'Dry flat in the shade', image: require('../../assets/care/dry4.png') }, { label: 'Drip dry in the shade', image: require('../../assets/care/dry2.png') }] },
  { group: 'Ironing', items: [
    { label: 'Do not iron', image: require('../../assets/care/noironing.png') }, { label: 'Iron', image: require('../../assets/care/ironing0.png') },
    { label: 'Iron, low heat', image: require('../../assets/care/ironing1.png') }, { label: 'Iron, medium heat', image: require('../../assets/care/ironing2.png') },
    { label: 'Iron, high heat', image: require('../../assets/care/ironing3.png') }] },
  { group: 'Professional care', items: [
    { label: 'Professional cleaning', image: require('../../assets/care/circ0.png') }, { label: 'Dry clean, HCS only', image: require('../../assets/care/F.png') },
    { label: 'Gentle cleaning with HCS', image: require('../../assets/care/F1.png') }, { label: 'Very gentle cleaning with HCS', image: require('../../assets/care/F2.png') },
    { label: 'Dry clean, PCE only', image: require('../../assets/care/P.png') }, { label: 'Gentle cleaning with PCE', image: require('../../assets/care/P1.png') },
    { label: 'Very gentle cleaning with PCE', image: require('../../assets/care/P2.png') }, { label: 'Do not dry clean', image: require('../../assets/care/circ1.png') },
    { label: 'Professional wet cleaning', image: require('../../assets/care/W.png') }, { label: 'Gentle wet cleaning', image: require('../../assets/care/W1.png') },
    { label: 'Very gentle wet cleaning', image: require('../../assets/care/W2.png') }, { label: 'Do not wet clean', image: require('../../assets/care/circ2.png') }] },
];
