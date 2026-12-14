import dataSource from '../config/data-source.js';
import { Partner } from '../partner/entities/partner.entity.js';
import { generateApiKey, hashApiKey } from '../partner/utils/api-key.util.js';

/** Generates and stores an API-key hash for an existing partner. */
async function provisionPartnerKey(): Promise<void> {
  const partnerId = process.argv[2];

  if (!partnerId) {
    throw new Error('Partner ID is required.');
  }

  await dataSource.initialize();

  try {
    const partnerRepository = dataSource.getRepository(Partner);

    const partner = await partnerRepository.findOne({
      where: { id: partnerId },
    });

    if (!partner) {
      throw new Error('Partner not found.');
    }

    if (!partner.isActive) {
      throw new Error('Partner is inactive.');
    }

    const apiKey = generateApiKey();
    const apiKeyHash = hashApiKey(apiKey);

    await partnerRepository.update(partnerId, {
      apiKeyHash,
    });

    console.log('API key provisioned successfully.');
    console.log('Partner:', partner.name);
    console.log('Partner ID:', partner.id);
    console.log('API Key:', apiKey);
    console.log('Save this key securely. It cannot be retrieved later.');
  } finally {
    await dataSource.destroy();
  }
}

provisionPartnerKey().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
