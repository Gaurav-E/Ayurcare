import type { Dosha } from "@prisma/client";

/**
 * Built-in Ayurvedic guidance per dosha, used to generate the automatic diet &
 * lifestyle plan (FR15). Admin-managed content (LifestyleContent) is shown
 * alongside it. General wellness guidance, not medical advice.
 */
export interface DoshaProfile {
  dosha: Dosha;
  name: string;
  elements: string;
  qualities: string[];
  whenBalanced: string[];
  whenImbalanced: string[];
  favour: string[];
  reduce: string[];
  meals: { breakfast: string[]; lunch: string[]; dinner: string[]; snacks: string[] };
  yoga: string[];
  lifestyle: string[];
  remedies: string[];
}

export const DOSHA_PROFILES: Record<Dosha, DoshaProfile> = {
  VATA: {
    dosha: "VATA",
    name: "Vata",
    elements: "Air + Space",
    qualities: ["Light", "Dry", "Cold", "Mobile", "Quick"],
    whenBalanced: ["Creative and enthusiastic", "Quick learner", "Lively and flexible"],
    whenImbalanced: ["Anxiety and worry", "Dry skin, constipation", "Irregular sleep and appetite"],
    favour: ["Warm, cooked, moist foods", "Sweet, sour and salty tastes", "Ghee, sesame oil", "Root vegetables, rice, oats", "Warm milk with spices"],
    reduce: ["Cold and raw foods", "Dry snacks and crackers", "Excess caffeine", "Bitter and astringent foods", "Skipping meals"],
    meals: {
      breakfast: ["Warm oatmeal with ghee, dates and cinnamon", "Stewed apples with cardamom"],
      lunch: ["Rice, moong dal with ghee and cumin", "Steamed carrots and sweet potato", "Buttermilk with roasted cumin"],
      dinner: ["Vegetable khichdi", "Warm soup of pumpkin or zucchini"],
      snacks: ["Soaked almonds", "Warm golden milk at bedtime"],
    },
    yoga: ["Tadasana (Mountain pose)", "Vrikshasana (Tree pose)", "Balasana (Child's pose)", "Slow Surya Namaskar", "Nadi Shodhana pranayama", "Long Shavasana"],
    lifestyle: ["Keep a regular daily routine", "Daily self-massage (abhyanga) with warm sesame oil", "Sleep by 10 pm", "Stay warm, avoid cold wind", "Gentle, grounding exercise"],
    remedies: ["Ashwagandha with warm milk for stress", "Triphala at night for constipation", "Ginger tea before meals for appetite"],
  },
  PITTA: {
    dosha: "PITTA",
    name: "Pitta",
    elements: "Fire + Water",
    qualities: ["Hot", "Sharp", "Oily", "Intense", "Focused"],
    whenBalanced: ["Sharp intellect", "Strong digestion", "Natural leader, confident"],
    whenImbalanced: ["Anger and irritability", "Acidity and heartburn", "Skin rashes, inflammation"],
    favour: ["Cool or warm (not hot) foods", "Sweet, bitter and astringent tastes", "Coconut, cucumber, leafy greens", "Basmati rice, wheat, barley", "Ghee in moderation"],
    reduce: ["Spicy, fried and sour foods", "Alcohol and excess coffee", "Tomatoes, vinegar, fermented foods", "Eating late or skipping meals", "Excess salt"],
    meals: {
      breakfast: ["Sweet fruits like pear and melon", "Wheat porridge with milk and cardamom"],
      lunch: ["Basmati rice, moong dal with coriander", "Lightly cooked greens and cucumber raita", "Coconut water"],
      dinner: ["Barley or wheat roti with bottle gourd sabzi", "Light vegetable soup with fennel"],
      snacks: ["Sweet lassi or coconut water", "Soaked raisins"],
    },
    yoga: ["Chandra Namaskar (Moon salutation)", "Bhujangasana (Cobra)", "Paschimottanasana (Seated forward bend)", "Ardha Matsyendrasana (Twist)", "Sheetali pranayama", "Shavasana"],
    lifestyle: ["Avoid midday sun and overheating", "Make time for leisure, not just goals", "Cool showers and walks by water", "Moonlight walks, calming music", "Avoid competitive overwork"],
    remedies: ["Amla for acidity and immunity", "Aloe vera juice to cool the system", "Coriander-fennel water after meals"],
  },
  KAPHA: {
    dosha: "KAPHA",
    name: "Kapha",
    elements: "Earth + Water",
    qualities: ["Heavy", "Slow", "Steady", "Cool", "Stable"],
    whenBalanced: ["Calm and loving", "Strong stamina", "Steady memory and loyalty"],
    whenImbalanced: ["Lethargy and oversleeping", "Weight gain", "Congestion and mucus"],
    favour: ["Light, warm, dry foods", "Pungent, bitter and astringent tastes", "Spices: ginger, black pepper, turmeric", "Millets, barley, legumes", "Lots of vegetables"],
    reduce: ["Heavy, oily and fried foods", "Dairy and sweets", "Cold drinks and ice cream", "Daytime naps", "Overeating"],
    meals: {
      breakfast: ["Light millet upma with vegetables", "Ginger tea with honey (not hot)"],
      lunch: ["Barley or millet roti with mixed dal", "Spiced steamed vegetables", "Small salad with lemon"],
      dinner: ["Early, light vegetable soup", "Moong dal with spinach"],
      snacks: ["Roasted chana", "Apple or pear"],
    },
    yoga: ["Brisk Surya Namaskar", "Virabhadrasana (Warrior)", "Ustrasana (Camel)", "Dhanurasana (Bow)", "Kapalabhati pranayama", "Bhastrika pranayama"],
    lifestyle: ["Wake before 6 am", "Daily vigorous exercise", "Avoid daytime sleep", "Dry massage (udvartana)", "Seek variety and new experiences"],
    remedies: ["Trikatu (ginger, pepper, pippali) for sluggish digestion", "Turmeric milk for congestion", "Warm water with honey and lemon in the morning"],
  },
};

export const doshaProfile = (d: Dosha) => DOSHA_PROFILES[d];
