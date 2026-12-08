// Provider onboarding: apply with documents, admin reviews, verified badge.
import { ProviderApplication, User } from "../models/index.js";
import { APPLICATION_STATUS, CATEGORIES, AREAS } from "../constants/index.js";
import { ApiError } from "../utils/ApiError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { saveFile } from "../utils/storage.js";
import { toArray, getPagination } from "../utils/parse.js";
import { notifyUser } from "../utils/notify.js";

// Provider submits (or re-submits after rejection) an application.
export const applyAsProvider = asyncHandler(async (req, res) => {
  const categories = toArray(req.body.categories);
  const areas = toArray(req.body.areas);
  const labels = toArray(req.body.labels);

  if (!categories.length || !areas.length) {
    throw new ApiError(400, "Select at least one service category and one area");
  }
  if (categories.some((c) => !CATEGORIES.includes(c)) || areas.some((a) => !AREAS.includes(a))) {
    throw new ApiError(400, "Invalid category or area");
  }
  if (!req.files?.length) throw new ApiError(400, "Upload at least one document");

  // Store every file, remembering a label for each one.
  const documents = [];
  for (const [i, file] of req.files.entries()) {
    const saved = await saveFile(file);
    documents.push({ ...saved, label: labels[i] || "Document" });
  }

  const data = {
    categories,
    areas,
    experienceYears: Number(req.body.experienceYears) || 0,
    bio: req.body.bio,
    documents,
  };

  const existing = await ProviderApplication.findOne({ user: req.user._id });
  if (existing && existing.status !== APPLICATION_STATUS.REJECTED) {
    throw new ApiError(409, `You already have a ${existing.status.toLowerCase()} application`);
  }

  // A rejected provider may re-apply: reuse the same document, reset the review fields.
  const application = existing
    ? Object.assign(existing, data, {
        status: APPLICATION_STATUS.PENDING,
        reviewedBy: undefined,
        reviewNote: undefined,
        reviewedAt: undefined,
      })
    : new ProviderApplication({ user: req.user._id, ...data });
  await application.save();

  res.status(201).json({ success: true, application });
});

export const myApplication = asyncHandler(async (req, res) => {
  const application = await ProviderApplication.findOne({ user: req.user._id });
  res.json({ success: true, application, isVerified: req.user.isVerified });
});

// Admin: list applications, optional ?status=Pending filter.
export const listApplications = asyncHandler(async (req, res) => {
  const { page, limit, skip } = getPagination(req.query);
  const filter = {};
  if (req.query.status) filter.status = req.query.status;

  const [applications, total] = await Promise.all([
    ProviderApplication.find(filter)
      .populate("user", "name email phone isVerified")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    ProviderApplication.countDocuments(filter),
  ]);
  res.json({ success: true, total, page, applications });
});

// Admin: approve or reject. Approval sets the verified badge on the user.
export const reviewApplication = asyncHandler(async (req, res) => {
  const { decision, note } = req.body;
  if (![APPLICATION_STATUS.APPROVED, APPLICATION_STATUS.REJECTED].includes(decision)) {
    throw new ApiError(400, "Decision must be Approved or Rejected");
  }
  if (decision === APPLICATION_STATUS.REJECTED && !note) {
    throw new ApiError(400, "Please give a reason when rejecting");
  }

  const application = await ProviderApplication.findById(req.params.id);
  if (!application) throw new ApiError(404, "Application not found");
  if (application.status !== APPLICATION_STATUS.PENDING) {
    throw new ApiError(409, "This application was already reviewed");
  }

  application.status = decision;
  application.reviewNote = note;
  application.reviewedBy = req.user._id;
  application.reviewedAt = new Date();
  await application.save();

  const approved = decision === APPLICATION_STATUS.APPROVED;
  await User.findByIdAndUpdate(application.user, { isVerified: approved });

  await notifyUser({
    user: application.user,
    type: "provider_review",
    title: approved ? "You are verified" : "Application rejected",
    message: approved
      ? "Your provider application was approved. You can now accept jobs."
      : `Your application was rejected: ${note}`,
  });

  res.json({ success: true, application });
});
