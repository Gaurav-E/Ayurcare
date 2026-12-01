/**
 * Demo data: one admin, three verified doctors (+ one awaiting verification),
 * two patients, a product catalogue, lifestyle content, articles, forum posts,
 * availability for the next week and a few past orders.
 *
 * All demo accounts use the password in SEED_PASSWORD (default "Ayurcare@123").
 */
import bcrypt from "bcryptjs";
import { PrismaClient, type Dosha } from "@prisma/client";

const prisma = new PrismaClient();
const PASSWORD = process.env.SEED_PASSWORD ?? "Ayurcare@123";

async function main() {
  // Used by the Docker entrypoint: seed a fresh database, never wipe an existing one.
  if (process.argv.includes("--if-empty") && (await prisma.user.count()) > 0) {
    console.log("Database already has data, skipping demo seed.");
    return;
  }
  console.log("Resetting demo data...");
  await prisma.$transaction([
    prisma.postLike.deleteMany(),
    prisma.forumComment.deleteMany(),
    prisma.forumPost.deleteMany(),
    prisma.article.deleteMany(),
    prisma.feedback.deleteMany(),
    prisma.orderItem.deleteMany(),
    prisma.order.deleteMany(),
    prisma.cartItem.deleteMany(),
    prisma.product.deleteMany(),
    prisma.productCategory.deleteMany(),
    prisma.lifestyleContent.deleteMany(),
    prisma.dietPlan.deleteMany(),
    prisma.healthReport.deleteMany(),
    prisma.appointment.deleteMany(),
    prisma.availabilitySlot.deleteMany(),
    prisma.prakritiAssessment.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  const passwordHash = await bcrypt.hash(PASSWORD, 12);

  const admin = await prisma.user.create({
    data: { firstName: "Asha", lastName: "Admin", email: "admin@ayurcare.dev", phone: "9876500000", role: "ADMIN", passwordHash },
  });

  const doctorSeed = [
    { firstName: "Meera", lastName: "Joshi", email: "meera@ayurcare.dev", specialization: "Kayachikitsa (General Medicine)", experienceYears: 12, qualification: "BAMS, MD (Ayurveda)", fee: 600, bio: "Focuses on lifestyle disorders, digestion and Prakriti-based preventive care." },
    { firstName: "Rohan", lastName: "Desai", email: "rohan@ayurcare.dev", specialization: "Panchakarma", experienceYears: 8, qualification: "BAMS, MD (Panchakarma)", fee: 800, bio: "Detox and rejuvenation therapies, chronic joint and skin conditions." },
    { firstName: "Kavya", lastName: "Nair", email: "kavya@ayurcare.dev", specialization: "Stree Roga (Women's Health)", experienceYears: 10, qualification: "BAMS, MS (Ayurveda)", fee: 700, bio: "PCOS, hormonal balance and pre/post-natal Ayurvedic care." },
  ];
  const doctors = [];
  for (const d of doctorSeed) {
    doctors.push(
      await prisma.user.create({
        data: {
          firstName: d.firstName,
          lastName: d.lastName,
          email: d.email,
          phone: "98765" + String(10000 + doctors.length),
          role: "DOCTOR",
          passwordHash,
          doctor: {
            create: { specialization: d.specialization, experienceYears: d.experienceYears, qualification: d.qualification, consultationFee: d.fee, bio: d.bio, isVerified: true },
          },
        },
        include: { doctor: true },
      }),
    );
  }
  await prisma.user.create({
    data: {
      firstName: "Arjun", lastName: "Mehta", email: "arjun@ayurcare.dev", phone: "9876520000", role: "DOCTOR", passwordHash,
      doctor: { create: { specialization: "Shalakya (ENT & Eye)", experienceYears: 3, qualification: "BAMS" } },
    },
  });

  const patients = [];
  for (const p of [
    { firstName: "Gaurav", lastName: "Patil", email: "patient@ayurcare.dev", gender: "MALE" as const, dob: "2003-05-14", h: 175, w: 68, bg: "B+" },
    { firstName: "Nisha", lastName: "Parmar", email: "nisha@ayurcare.dev", gender: "FEMALE" as const, dob: "2002-11-02", h: 160, w: 54, bg: "O+" },
  ]) {
    patients.push(
      await prisma.user.create({
        data: {
          firstName: p.firstName, lastName: p.lastName, email: p.email, phone: "98765" + String(30000 + patients.length), role: "PATIENT", passwordHash,
          patient: { create: { gender: p.gender, dateOfBirth: new Date(p.dob), heightCm: p.h, weightKg: p.w, bloodGroup: p.bg } },
        },
        include: { patient: true },
      }),
    );
  }

  // Availability: next 7 days, 10:00-13:00 IST in 30-minute slots.
  const now = new Date();
  const slots = [];
  for (const d of doctors) {
    for (let day = 1; day <= 7; day++) {
      const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + day, 4, 30)); // 10:00 IST
      for (let i = 0; i < 6; i++) {
        const startsAt = new Date(base.getTime() + i * 30 * 60_000);
        slots.push({ doctorId: d.doctor!.id, startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60_000) });
      }
    }
  }
  await prisma.availabilitySlot.createMany({ data: slots });

  // A completed past consultation with a report, so the demo patient has history.
  const meera = doctors[0].doctor!;
  const gaurav = patients[0].patient!;
  const pastSlot = await prisma.availabilitySlot.create({
    data: { doctorId: meera.id, startsAt: new Date(now.getTime() - 5 * 86_400_000), endsAt: new Date(now.getTime() - 5 * 86_400_000 + 30 * 60_000) },
  });
  const pastAppt = await prisma.appointment.create({
    data: {
      patientId: gaurav.id, doctorId: meera.id, slotId: pastSlot.id, scheduledAt: pastSlot.startsAt, status: "COMPLETED",
      reason: "Acidity and disturbed sleep",
      consultationNotes: "Pitta aggravation from irregular meals and late nights. Advised cooling diet, fixed meal times and Sheetali pranayama.",
    },
  });
  await prisma.healthReport.create({
    data: {
      patientId: gaurav.id, doctorId: meera.id, appointmentId: pastAppt.id, reportDate: pastSlot.startsAt,
      diagnosis: "Amlapitta (hyperacidity) with Pitta aggravation",
      prescription: "Avipattikar churna 3 g with warm water before dinner for 21 days. Amla juice 20 ml in the morning. Avoid spicy, fried and fermented food.",
    },
  });
  await prisma.feedback.create({
    data: { patientId: gaurav.id, doctorId: meera.id, rating: 5, category: "DOCTOR", comment: "Very patient and explained the diet changes clearly." },
  });
  await prisma.prakritiAssessment.create({
    data: {
      patientId: gaurav.id,
      answers: {},
      prakriti: "Pitta",
      dominantDosha: "PITTA",
      confidence: 0.81,
      vataPct: 24.5,
      pittaPct: 52.3,
      kaphaPct: 23.2,
      probabilities: { Pitta: 0.81, "Vata-Pitta": 0.09, "Pitta-Kapha": 0.07, Vata: 0.01, Kapha: 0.01, "Vata-Kapha": 0.005, Tridoshic: 0.005 },
      modelVersion: "seed",
      createdAt: new Date(now.getTime() - 6 * 86_400_000),
    },
  });

  // Shop
  const catNames = ["Herbal Supplements", "Churna & Powders", "Oils & Massage", "Skin & Hair Care", "Teas & Drinks", "Wellness Devices"];
  const cats = Object.fromEntries(
    await Promise.all(catNames.map(async (name) => [name, (await prisma.productCategory.create({ data: { name } })).id] as const)),
  );
  const products: { name: string; cat: string; price: number; stock: number; doshas: Dosha[]; ailments: string[]; description: string }[] = [
    { name: "Ashwagandha Capsules (60)", cat: "Herbal Supplements", price: 349, stock: 120, doshas: ["VATA", "KAPHA"], ailments: ["stress", "anxiety", "insomnia", "fatigue"], description: "Adaptogenic root extract that supports calm energy, sleep and stress resilience." },
    { name: "Triphala Churna 100 g", cat: "Churna & Powders", price: 180, stock: 200, doshas: ["VATA", "PITTA", "KAPHA"], ailments: ["constipation", "digestion", "detox"], description: "Classic blend of amalaki, bibhitaki and haritaki for gentle daily cleansing." },
    { name: "Avipattikar Churna 100 g", cat: "Churna & Powders", price: 165, stock: 90, doshas: ["PITTA"], ailments: ["acidity", "heartburn", "indigestion"], description: "Cooling digestive formula traditionally used for hyperacidity." },
    { name: "Amla Juice 1 L", cat: "Teas & Drinks", price: 220, stock: 75, doshas: ["PITTA"], ailments: ["acidity", "immunity", "hair fall"], description: "Cold-pressed Indian gooseberry juice, rich in vitamin C." },
    { name: "Brahmi Tablets (60)", cat: "Herbal Supplements", price: 299, stock: 60, doshas: ["VATA", "PITTA"], ailments: ["memory", "stress", "focus"], description: "Supports memory, focus and a calm mind." },
    { name: "Mahanarayan Oil 200 ml", cat: "Oils & Massage", price: 395, stock: 40, doshas: ["VATA"], ailments: ["joint pain", "stiffness", "arthritis"], description: "Warming massage oil for joints and muscles." },
    { name: "Sesame Abhyanga Oil 500 ml", cat: "Oils & Massage", price: 310, stock: 55, doshas: ["VATA"], ailments: ["dry skin", "insomnia"], description: "Cured sesame oil for daily self-massage, grounding for Vata." },
    { name: "Kumkumadi Face Oil 30 ml", cat: "Skin & Hair Care", price: 549, stock: 30, doshas: ["PITTA", "VATA"], ailments: ["pigmentation", "dull skin"], description: "Saffron-based night serum for an even, glowing complexion." },
    { name: "Neem & Tulsi Face Wash", cat: "Skin & Hair Care", price: 160, stock: 140, doshas: ["PITTA", "KAPHA"], ailments: ["acne", "oily skin"], description: "Purifying cleanser for oily and acne-prone skin." },
    { name: "Bhringraj Hair Oil 200 ml", cat: "Skin & Hair Care", price: 275, stock: 8, doshas: ["PITTA"], ailments: ["hair fall", "greying", "dandruff"], description: "Strengthens roots and nourishes the scalp." },
    { name: "Trikatu Churna 100 g", cat: "Churna & Powders", price: 150, stock: 65, doshas: ["KAPHA"], ailments: ["indigestion", "congestion", "weight gain"], description: "Ginger, black pepper and pippali to kindle sluggish digestion." },
    { name: "Tulsi Ginger Tea (25 bags)", cat: "Teas & Drinks", price: 140, stock: 180, doshas: ["KAPHA", "VATA"], ailments: ["cold", "cough", "congestion", "immunity"], description: "Warming herbal tea for seasonal colds and immunity." },
    { name: "Chyawanprash 500 g", cat: "Herbal Supplements", price: 330, stock: 100, doshas: ["VATA", "PITTA", "KAPHA"], ailments: ["immunity", "fatigue"], description: "Time-tested rasayana jam with amla and 40+ herbs." },
    { name: "Giloy Ghanvati (60)", cat: "Herbal Supplements", price: 199, stock: 6, doshas: ["PITTA", "KAPHA"], ailments: ["fever", "immunity"], description: "Guduchi extract tablets for immunity and recovery." },
    { name: "Copper Water Bottle 1 L", cat: "Wellness Devices", price: 699, stock: 35, doshas: ["KAPHA", "PITTA"], ailments: ["digestion"], description: "Pure copper bottle; store water overnight for tamra jal." },
    { name: "Neti Pot (Ceramic)", cat: "Wellness Devices", price: 450, stock: 25, doshas: ["KAPHA"], ailments: ["sinus", "congestion", "allergy"], description: "For jala neti nasal cleansing." },
  ];
  const created = [];
  for (const p of products) {
    created.push(
      await prisma.product.create({
        data: { name: p.name, description: p.description, price: p.price, stock: p.stock, categoryId: cats[p.cat], doshas: p.doshas, ailments: p.ailments },
      }),
    );
  }

  // Past orders across the last few weeks for the sales report.
  const statuses = ["DELIVERED", "DELIVERED", "SHIPPED", "PAID", "DELIVERED", "PENDING", "CANCELLED", "DELIVERED"] as const;
  for (let i = 0; i < 14; i++) {
    const buyer = patients[i % 2];
    const picks = [created[i % created.length], created[(i * 3 + 1) % created.length]];
    const qty = [1 + (i % 2), 1];
    const total = picks.reduce((s, p, k) => s + Number(p.price) * qty[k], 0);
    const status = statuses[i % statuses.length];
    await prisma.order.create({
      data: {
        userId: buyer.id,
        status,
        totalAmount: total,
        shippingAddress: "12 Sardar Patel Marg, Bardoli, Gujarat 394601",
        paymentRef: status === "PENDING" ? null : `UPI-SEED${1000 + i}`,
        trackingNumber: status === "SHIPPED" || status === "DELIVERED" ? `IN${700000 + i}` : null,
        createdAt: new Date(now.getTime() - (i * 2 + 1) * 86_400_000),
        items: { create: picks.map((p, k) => ({ productId: p.id, quantity: qty[k], priceAtOrder: p.price })) },
      },
    });
  }

  // Lifestyle & remedy content (admin-managed)
  const content: { type: "DIET" | "YOGA" | "LIFESTYLE" | "REMEDY"; dosha: Dosha | null; title: string; body: string; ailments?: string[] }[] = [
    { type: "DIET", dosha: "VATA", title: "Warm breakfast bowls for Vata", body: "Start the day with cooked grains like oats or rice porridge, a spoon of ghee, soaked almonds and warming spices (cinnamon, cardamom, ginger). Avoid cold cereal and iced drinks." },
    { type: "DIET", dosha: "PITTA", title: "Cooling summer plate for Pitta", body: "Favour cucumber, coconut, leafy greens, sweet fruits, basmati rice and moong dal. Season with coriander and fennel instead of chilli. Eat lunch as your main meal." },
    { type: "DIET", dosha: "KAPHA", title: "Light and spicy meals for Kapha", body: "Prefer millets, barley and lightly spiced vegetables. Use ginger, black pepper and turmeric. Keep dinner small and early, and skip heavy desserts." },
    { type: "YOGA", dosha: "VATA", title: "Grounding evening flow", body: "Slow Surya Namaskar (3 rounds), Tadasana, Vrikshasana, Balasana and 10 minutes of Nadi Shodhana. Finish with a long Shavasana under a blanket." },
    { type: "YOGA", dosha: "PITTA", title: "Cooling Chandra Namaskar sequence", body: "Moon salutations, Bhujangasana, seated forward bend and spinal twists. Breathe through the mouth with Sheetali pranayama to release heat." },
    { type: "YOGA", dosha: "KAPHA", title: "Energising morning practice", body: "Brisk Surya Namaskar (8-12 rounds), Warrior poses, Camel and Bow. Follow with Kapalabhati and Bhastrika to clear heaviness." },
    { type: "LIFESTYLE", dosha: null, title: "Dinacharya: the Ayurvedic daily routine", body: "Wake before sunrise, scrape the tongue, drink warm water, move your body, eat the main meal at midday and wind down by 10 pm. Consistency matters more than perfection." },
    { type: "LIFESTYLE", dosha: "VATA", title: "Abhyanga: daily self-massage", body: "Warm sesame oil, massage from head to toe with long strokes on limbs and circles on joints, leave on 15 minutes, then a warm shower." },
    { type: "REMEDY", dosha: "PITTA", title: "Coriander-fennel water for acidity", body: "Soak 1 tsp each of coriander and fennel seeds overnight in a glass of water. Strain and sip in the morning.", ailments: ["acidity", "heartburn", "indigestion"] },
    { type: "REMEDY", dosha: "KAPHA", title: "Ginger-honey for cough and cold", body: "Mix 1 tsp fresh ginger juice with 1 tsp honey (not heated). Take twice a day.", ailments: ["cough", "cold", "congestion"] },
    { type: "REMEDY", dosha: "VATA", title: "Nutmeg milk for better sleep", body: "A pinch of nutmeg and cardamom in warm milk 30 minutes before bed calms the mind.", ailments: ["insomnia", "stress", "anxiety"] },
    { type: "REMEDY", dosha: null, title: "Triphala for regularity", body: "Half a teaspoon of Triphala churna in warm water at bedtime supports gentle bowel movement.", ailments: ["constipation", "digestion"] },
    { type: "REMEDY", dosha: "VATA", title: "Warm castor oil pack for joint stiffness", body: "Apply warm castor or Mahanarayan oil to stiff joints and cover with a warm cloth for 20 minutes.", ailments: ["joint pain", "stiffness", "arthritis"] },
    { type: "REMEDY", dosha: "PITTA", title: "Aloe vera gel for skin rashes", body: "Apply fresh aloe gel to irritated skin twice daily for a cooling effect.", ailments: ["rash", "acne", "sunburn"] },
  ];
  await prisma.lifestyleContent.createMany({ data: content.map((c) => ({ ...c, ailments: c.ailments ?? [], createdById: admin.id })) });

  await prisma.article.createMany({
    data: [
      {
        authorId: doctors[0].id, kind: "ARTICLE",
        title: "Prakriti assessment: what your constitution says about your health",
        summary: "How Ayurveda classifies body constitution into Vata, Pitta and Kapha, and how a questionnaire can estimate it.",
        body: "Prakriti is the constitution you are born with: a unique mix of the three doshas. Classical texts describe physical, physiological and psychological traits for each. A structured questionnaire turns these traits into evidence, which a trained model can weigh to estimate your dominant dosha. The result is a starting point for a conversation with your Vaidya, not a diagnosis.",
      },
      {
        authorId: doctors[1].id, kind: "ARTICLE",
        title: "Nadi Pariksha meets sensors: the state of pulse-based diagnosis",
        summary: "A look at research on sensor-based pulse examination (Fatangare & Bhingarkar, 2024) and what it could mean for remote care.",
        body: "Traditional Nadi Pariksha reads the radial pulse at three points for Vata, Pitta and Kapha. Recent research uses pressure and PPG sensors to capture the waveform and extract features like rate (Vega), rhythm (Tala) and force (Bala). Standardisation remains the main challenge, but wearable pulse capture is a promising direction for AyurCare's future roadmap.",
      },
      {
        authorId: doctors[2].id, kind: "BLOG",
        title: "Five seasonal habits for the Indian winter (Hemant Ritu)",
        summary: "Simple Ritucharya practices to stay strong and balanced in the cold months.",
        body: "In Hemant Ritu digestive fire is strong. Enjoy nourishing foods like sesame, jaggery and ghee, keep warm, oil your skin daily, exercise in the morning sun and avoid cold drinks.",
      },
      {
        authorId: doctors[0].id, kind: "VIDEO",
        title: "Guided Nadi Shodhana (alternate nostril breathing)",
        summary: "A 10-minute guided pranayama session to calm Vata and settle the mind.",
        body: "Sit comfortably, close the right nostril and inhale through the left, switch and exhale through the right. Continue for 10 rounds, keeping the breath slow and even.",
        mediaUrl: "https://www.youtube.com/results?search_query=nadi+shodhana+guided",
      },
    ],
  });

  const post = await prisma.forumPost.create({
    data: {
      authorId: patients[0].id,
      title: "Best breakfast for Pitta in summer?",
      body: "My assessment came out Pitta and I get acidity if I skip breakfast. What do you all eat in the mornings when it's hot?",
      tags: ["pitta", "diet", "acidity"],
    },
  });
  await prisma.forumComment.createMany({
    data: [
      { postId: post.id, authorId: doctors[0].id, body: "Sweet fruits like melon or pear, or a light wheat porridge with cardamom. Avoid coffee on an empty stomach." },
      { postId: post.id, authorId: patients[1].id, body: "Soaked raisins and coconut water work well for me!" },
    ],
  });
  await prisma.postLike.createMany({ data: [{ postId: post.id, userId: patients[1].id }, { postId: post.id, userId: doctors[0].id }] });
  await prisma.forumPost.create({
    data: { authorId: doctors[1].id, title: "Tip: oil pulling for oral health", body: "Swish a tablespoon of sesame or coconut oil for 5-10 minutes in the morning, then spit and rinse. Great for gums and freshness.", tags: ["tips", "daily-routine"] },
  });

  console.log(`Seeded. Demo accounts (password: ${PASSWORD}):`);
  console.log("  admin@ayurcare.dev  | meera@ayurcare.dev (doctor) | patient@ayurcare.dev");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
