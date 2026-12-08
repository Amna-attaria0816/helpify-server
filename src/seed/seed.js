// Creates synthetic demo accounts. Safe to re-run: it wipes only the seeded emails.
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { connectDB } from "../config/db.js";
import { User, Wallet, ProviderApplication } from "../models/index.js";
import { ROLES, APPLICATION_STATUS } from "../constants/index.js";

const demoUsers = [
  { name: "Demo Admin", email: "admin@helpify.test", role: ROLES.ADMIN },
  { name: "Demo Customer", email: "customer@helpify.test", role: ROLES.CUSTOMER, wallet: 500000 },
  { name: "Demo Provider", email: "provider@helpify.test", role: ROLES.PROVIDER, isVerified: true },
  { name: "Pending Provider", email: "pending@helpify.test", role: ROLES.PROVIDER },
];

async function seed() {
  await connectDB();
  const emails = demoUsers.map((u) => u.email);
  const old = await User.find({ email: { $in: emails } });
  const oldIds = old.map((u) => u._id);
  await Wallet.deleteMany({ user: { $in: oldIds } });
  await ProviderApplication.deleteMany({ user: { $in: oldIds } });
  await User.deleteMany({ email: { $in: emails } });

  for (const { wallet = 0, ...data } of demoUsers) {
    const user = await User.create({ ...data, password: env.seedPassword });
    await Wallet.create({ user: user._id, balance: wallet });

    // Give both demo providers an application so the admin review flow can be tried.
    if (user.role === ROLES.PROVIDER) {
      const approved = user.isVerified;
      await ProviderApplication.create({
        user: user._id,
        categories: ["Plumbing", "Electrician"],
        areas: ["Gulshan-e-Iqbal", "North Nazimabad"],
        experienceYears: 3,
        bio: "Seeded demo provider",
        documents: [
          { label: "Demo document", url: "/uploads/demo.pdf", storage: "local", originalName: "demo.pdf" },
        ],
        status: approved ? APPLICATION_STATUS.APPROVED : APPLICATION_STATUS.PENDING,
      });
    }
  }
  console.log(`Seeded ${demoUsers.length} users. Password comes from SEED_PASSWORD.`);
  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
