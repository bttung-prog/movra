import rateLimit from "express-rate-limit";

import { AUTH_MESSAGES } from "../constants/messages.js";
import { ApiError } from "../utils/ApiError.js";

const createRateLimiter = ({
  windowMs = 15 * 60 * 1000,
  limit = 20,
  message = AUTH_MESSAGES.TOO_MANY_REQUESTS,
} = {}) => {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new ApiError(429, message)),
  });
};

export default createRateLimiter;
