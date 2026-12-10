import { httpLimiters } from "../services/rateLimitService.js";

export const apiLimiter = httpLimiters.api;
export const registerLimiter = httpLimiters.register;
export const reactionLimiter = httpLimiters.reaction;
export const groupCreateLimiter = httpLimiters.groupCreate;
export const groupManageLimiter = httpLimiters.groupManage;
export const avatarUploadLimiter = httpLimiters.avatarUpload;
export const userSearchLimiter = httpLimiters.userSearch;
export const messageHistoryLimiter = httpLimiters.messageHistory;
export const deliveryReceiptLimiter = httpLimiters.deliveryReceipt;
export const readReceiptLimiter = httpLimiters.readReceipt;
