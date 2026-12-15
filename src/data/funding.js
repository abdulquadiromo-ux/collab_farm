// Funding packages, investments, tranches and money movements.
// A "funding package" is the investable unit of an approved cooperative project (see docs/REQUIREMENTS_DIGEST.md).

export const CATEGORIES = ['Crop Farming', 'Fishery', 'Mixed Farming', 'Livestock', 'Poultry'];

export const TRANCHE_PLANS = {
  'Crop Farming': [
    { number: 1, name: 'Project preparation & planting', purpose: 'Approved land preparation, supplier deposits, initial inputs and planting', share: 0.4, conditions: ['Cooperative accountability agreement signed', 'Supplier quotations verified', 'Farmer participation agreements signed'] },
    { number: 2, name: 'Crop maintenance', purpose: 'Released after planting and field maintenance milestones are verified', share: 0.35, conditions: ['Planting report with photos and GPS', 'Field inspection completed'] },
    { number: 3, name: 'Harvest', purpose: 'Harvesting, storage and other agreed closeout expenses', share: 0.25, conditions: ['Crop maintenance report approved', 'Storage arrangements confirmed'] },
  ],
  Fishery: [
    { number: 1, name: 'Pond preparation & stocking', purpose: 'Prepare ponds, water systems, purchase fingerlings and deliver initial supplies', share: 0.4, conditions: ['Cooperative accountability agreement signed', 'Pond inspection approved', 'Farmer participation agreements signed'] },
    { number: 2, name: 'Feed and fish care', purpose: 'Support feed, water quality management and fish health during the cycle', share: 0.35, conditions: ['Stocking quantities and receipts recorded', 'Growth and water quality report approved'] },
    { number: 3, name: 'Harvest and sale', purpose: 'Fund harvest, handling, storage and market delivery', share: 0.25, conditions: ['Harvest weights verified', 'Sales or buyer delivery records submitted'] },
  ],
  'Mixed Farming': [
    { number: 1, name: 'Farm setup and inputs', purpose: 'Prepare land, animal housing and deliver seeds, young stock and initial inputs', share: 0.4, conditions: ['Cooperative accountability agreement signed', 'Land and housing inspection approved', 'Farmer participation agreements signed'] },
    { number: 2, name: 'Growing and husbandry', purpose: 'Support crop care, animal health and ongoing farm operations', share: 0.35, conditions: ['Input delivery receipts uploaded', 'Crop and livestock progress report approved'] },
    { number: 3, name: 'Harvest and processing', purpose: 'Support crop harvest, animal sale, storage and agreed processing', share: 0.25, conditions: ['Harvest or sales quantities verified', 'Storage or processing records submitted'] },
  ],
  Livestock: [
    { number: 1, name: 'Housing and stock preparation', purpose: 'Prepare animal housing, fencing, water and purchase approved stock', share: 0.4, conditions: ['Cooperative accountability agreement signed', 'Housing and fencing inspection approved', 'Farmer participation agreements signed'] },
    { number: 2, name: 'Feed, health and rearing', purpose: 'Provide feed, vaccinations, veterinary support and rearing care', share: 0.35, conditions: ['Stock delivery and count recorded', 'Veterinary and herd progress report approved'] },
    { number: 3, name: 'Sale and closeout', purpose: 'Prepare animals for sale and record proceeds and final costs', share: 0.25, conditions: ['Sale weights and buyer records verified', 'Final livestock and cost reconciliation submitted'] },
  ],
  Poultry: [
    { number: 1, name: 'Housing and brooding setup', purpose: 'Prepare poultry housing, biosecurity, approved chicks and brooding setup', share: 0.4, conditions: ['Cooperative accountability agreement signed', 'Poultry house and biosecurity inspection approved', 'Farmer participation agreements signed'] },
    { number: 2, name: 'Growing and flock care', purpose: 'Support feed, vaccines and flock health through the grow-out period', share: 0.35, conditions: ['Chick delivery count recorded', 'Flock mortality and growth report approved'] },
    { number: 3, name: 'Processing and sale', purpose: 'Support agreed processing, transport and market delivery', share: 0.25, conditions: ['Sale or processing quantities verified', 'Buyer and delivery records submitted'] },
  ],
};

export const TRANCHE_PLAN = TRANCHE_PLANS['Crop Farming'];
export const tranchePlanFor = (category) => TRANCHE_PLANS[category] || TRANCHE_PLAN;
