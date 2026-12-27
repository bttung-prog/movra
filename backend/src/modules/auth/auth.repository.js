import { MAX_OTP_ATTEMPTS } from "../../constants/auth/auth.js";

import RefreshToken from "./refresh_token.js";
import RegisterOtp from "./registerOtp.js";
import PasswordResetOtp from "./passwordResetOtp.js";

// ==================== Refresh Token ====================
const createRefreshToken = (userId, refreshToken) => {
  return RefreshToken.findOneAndUpdate(
    { userId: userId },
    {
      token: refreshToken,
      expiresAt: new Date(
        Date.now() + Number(process.env.REFRESH_TOKEN_EXPIRES_MS),
      ),
    },
    { new: true, upsert: true },
  );
};

const rotateRefreshToken = (userId, oldRefreshToken, newRefreshToken) => {
  return RefreshToken.findOneAndUpdate(
    {
      userId,
      token: oldRefreshToken,
    },
    {
      token: newRefreshToken,
      expiresAt: new Date(
        Date.now() + Number(process.env.REFRESH_TOKEN_EXPIRES_MS),
      ),
    },
    { new: true },
  ).lean();
};

const findRefreshToken = (refreshToken) => {
  return RefreshToken.findOne({
    token: refreshToken,
  }).lean();
};

const deleteRefreshToken = (refreshToken) => {
  return RefreshToken.deleteOne({
    token: refreshToken,
  });
};

const deleteRefreshTokenByUserId = (userId) => {
  return RefreshToken.deleteOne({ userId });
};

const upsertByUniqueKey = async (Model, filter, update) => {
  try {
    return await Model.findOneAndUpdate(filter, update, {
      new: true,
      upsert: true,
    });
  } catch (error) {
    if (error?.code !== 11000) {
      throw error;
    }

    return Model.findOneAndUpdate(filter, update, {
      new: true,
      upsert: true,
    });
  }
};

// ==================== Register OTP ====================
const createRegisterOtp = ({
  email,
  otp,
  expiresAt,
  attempts = 0,
  pendingRegistration,
}) => {
  return upsertByUniqueKey(
    RegisterOtp,
    { email },
    { otp, expiresAt, attempts, pendingRegistration },
  );
};

const findRegisterOtpByEmail = (email) => {
  return RegisterOtp.findOne({ email }).lean();
};

const deleteRegisterOtpByEmail = (email, otp = null) => {
  return RegisterOtp.deleteOne(otp ? { email, otp } : { email });
};

const incrementRegisterOtpAttempts = (email) => {
  return RegisterOtp.findOneAndUpdate(
    { email, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_OTP_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true, timestamps: false },
  ).lean();
};

const consumeRegisterOtp = (email, otp, session = null) => {
  return RegisterOtp.findOneAndDelete(
    {
      email,
      otp,
      expiresAt: { $gt: new Date() },
      attempts: { $lt: MAX_OTP_ATTEMPTS },
    },
    { session },
  ).lean();
};

// ==================== Password Reset OTP ====================
const createPasswordResetOtp = ({ email, otp, expiresAt, attempts = 0 }) => {
  return upsertByUniqueKey(
    PasswordResetOtp,
    { email },
    { otp, expiresAt, attempts },
  );
};

const findPasswordResetOtpByEmail = (email) => {
  return PasswordResetOtp.findOne({ email }).lean();
};

const deletePasswordResetOtpByEmail = (email, otp = null) => {
  return PasswordResetOtp.deleteOne(otp ? { email, otp } : { email });
};

const incrementPasswordResetOtpAttempts = (email) => {
  return PasswordResetOtp.findOneAndUpdate(
    { email, expiresAt: { $gt: new Date() }, attempts: { $lt: MAX_OTP_ATTEMPTS } },
    { $inc: { attempts: 1 } },
    { new: true, timestamps: false },
  ).lean();
};

const consumePasswordResetOtp = (email, otp) => {
  return PasswordResetOtp.findOneAndDelete({
    email,
    otp,
    expiresAt: { $gt: new Date() },
    attempts: { $lt: MAX_OTP_ATTEMPTS },
  }).lean();
};

export default {
  // Refresh Token
  createRefreshToken,
  rotateRefreshToken,
  findRefreshToken,
  deleteRefreshToken,
  deleteRefreshTokenByUserId,

  // Register OTP
  createRegisterOtp,
  findRegisterOtpByEmail,
  deleteRegisterOtpByEmail,
  incrementRegisterOtpAttempts,
  consumeRegisterOtp,

  // Password Reset OTP
  createPasswordResetOtp,
  findPasswordResetOtpByEmail,
  deletePasswordResetOtpByEmail,
  incrementPasswordResetOtpAttempts,
  consumePasswordResetOtp,
};
