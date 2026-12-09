import Joi from 'joi';

/** Validates incoming loan booking details. */
export const createLoanSchema = Joi.object({
  partnerId: Joi.string().uuid().required(),

  borrowerName: Joi.string().trim().min(1).max(255).required(),

  amount: Joi.number()
    .integer()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .required(),

  interestRate: Joi.number().min(0).max(999.99).precision(2).required(),

  tenure: Joi.number().integer().positive().max(2147483647).required(),
}).prefs({
  abortEarly: false,
  convert: false,
});
