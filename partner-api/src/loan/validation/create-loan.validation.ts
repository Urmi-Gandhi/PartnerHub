import Joi from 'joi';

/** Validates loan booking input before database operations. */
export const createLoanSchema = Joi.object({
  partnerId: Joi.string().uuid().required(),
  partnerLoanRef: Joi.string().trim().min(1).max(100).required(),
  borrowerName: Joi.string().trim().min(1).max(255).required(),
  borrowerPan: Joi.string()
    .pattern(/^[A-Z]{5}[0-9]{4}[A-Z]$/)
    .required(),
  amount: Joi.number()
    .integer()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .required(),
  interestRate: Joi.number().min(0).max(999.99).precision(2).required(),
  tenure: Joi.number().integer().positive().max(2147483647).required(),
})
  .required()
  .prefs({
    abortEarly: false,
    convert: false,
  });
