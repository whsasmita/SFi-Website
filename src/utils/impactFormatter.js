/**
 * Impact Formatter & Contextualizer for SFi Frontend
 * Normalizes quantitative impact expressions into clean, professional, and human-readable context in English.
 * Prevents confusion between government relief/assistance funds and actual physical/economic damages.
 */

const RELIEF_REGEX = /\b(compensation|remedy|relief|aid|subsid(?:y|ies)?|grant|funds?|budget|payout|allowance|assistance|เยียวยา|ชดเชย|ช่วยเหลือ)\b/i;
const DAMAGE_REGEX = /\b(damage(?:\s+cost)?|loss|losses|financial\s+loss|economic\s+loss|cost\s+of\s+damage|destroyed|ruin(?:ed)?|damages|ความเสียหาย|สูญเสีย)\b/i;
const PER_HOUSEHOLD_REGEX = /\b(per\s+(?:household|family|hh)|ต่อ(?:ครัวเรือน|ครอบครัว))\b/i;

const FATALITY_REGEX = /\b(died|dead|death|deaths|body|bodies|drowned|fatalities|perished|killed)\b/i;
const INJURY_REGEX = /\b(injured|injury|injuries)\b/i;
const DISPLACED_REGEX = /\b(evacuees?|refugees?|displaced|shelter|อพยพ)\b/i;
const HOUSEHOLDS_REGEX = /\b(households?|families|family|hh|ครัวเรือน)\b/i;

const HOUSES_REGEX = /\b(houses?|homes?|หลัง)\b/i;
const FARMLAND_REGEX = /\b(rai|farmland|crop|paddy|ไร่)\b/i;
const VILLAGES_REGEX = /\b(villages?|communities|community|หมู่บ้าน)\b/i;
const INFRA_REGEX = /\b(roads?|bridges?|facilities|structures?|ถนน|สะพาน)\b/i;

const CM_REGEX = /\b(cm|centimeters?|ซม)\b/i;
const METER_REGEX = /\b(meters?|m|เมตร)\b/i;
const DISCHARGE_REGEX = /\b(m3\/s|cubic|discharge)\b/i;
const RAINFALL_REGEX = /\b(mm|millimeters?|มม)\b/i;

/**
 * Format raw number with comma separator and compact decimals (en-US locale)
 */
function formatNumber(num) {
  if (num === null || num === undefined || isNaN(num)) return '';
  const parsed = Number(num);
  return parsed.toLocaleString('en-US', {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  });
}

/**
 * Analyzes and formats an impact record into a structured, contextual object
 * @param {Object} impact
 * @param {string} [impact.impactType]
 * @param {string} [impact.rawExpression]
 * @param {number} [impact.quantityValue]
 * @param {string} [impact.unit]
 * @param {string} [impact.subtype]
 * @returns {Object} Contextualized impact display metadata
 */
export function formatImpactContext(impact) {
  if (!impact) {
    return {
      category: 'Impact',
      badgeText: 'N/A',
      description: 'Impact evidence data not available',
      variant: 'neutral',
      isRelief: false,
      isDamage: false,
    };
  }

  const raw = (impact.rawExpression || '').trim();
  const rawLower = raw.toLowerCase();
  const impactType = impact.impactType || 'GeneralImpact';
  const val = impact.quantityValue;
  const numStr = val !== null && val !== undefined ? formatNumber(val) : '';

  // 1. Economic Impact: Crucial check between Relief/Compensation vs Disaster Damage
  if (impactType === 'EconomicImpact' || /\b(baht|thb|฿|million|billion)\b/i.test(rawLower)) {
    const isRelief = RELIEF_REGEX.test(rawLower) || impact.subtype === 'ReliefCompensation';
    const isPerHh = PER_HOUSEHOLD_REGEX.test(rawLower) || (impact.unit && impact.unit.includes('household'));
    const isMillion = /million/i.test(rawLower) || (impact.unit && impact.unit.includes('million'));
    const isBillion = /billion/i.test(rawLower);

    let unitLabel = 'Baht';
    if (isMillion || isBillion) {
      unitLabel = 'Million Baht';
    }

    if (isRelief) {
      if (isPerHh) {
        return {
          category: 'Disaster Relief',
          badgeText: `${numStr || raw} Baht / Household`,
          description: `Government Relief / Compensation per Household`,
          variant: 'relief',
          isRelief: true,
          isDamage: false,
        };
      }
      return {
        category: 'Relief Fund',
        badgeText: `${numStr} ${unitLabel}`,
        description: `Disaster Relief & Recovery Budget Allocation`,
        variant: 'relief',
        isRelief: true,
        isDamage: false,
      };
    }

    // Direct Economic Damage / Loss
    const isExplicitDamage = DAMAGE_REGEX.test(rawLower) || impact.subtype === 'EconomicDamage';
    return {
      category: isExplicitDamage ? 'Estimated Damage' : 'Financial Impact',
      badgeText: `${numStr} ${unitLabel}`,
      description: `Estimated Direct Economic & Property Loss`,
      variant: 'damage',
      isRelief: false,
      isDamage: true,
    };
  }

  // 2. Human Impact: Households vs Fatalities vs Injured vs General
  if (impactType === 'HumanImpact' || HOUSEHOLDS_REGEX.test(rawLower) || FATALITY_REGEX.test(rawLower) || INJURY_REGEX.test(rawLower)) {
    if (FATALITY_REGEX.test(rawLower) || impact.unit === 'fatalities' || impact.subtype === 'Fatalities') {
      return {
        category: 'Fatalities',
        badgeText: `${numStr || raw} Deaths`,
        description: `Confirmed Flood Disaster Fatalities`,
        variant: 'fatality',
        isRelief: false,
        isDamage: true,
      };
    }

    if (INJURY_REGEX.test(rawLower) || impact.unit === 'injured_persons' || impact.subtype === 'InjuredPersons') {
      return {
        category: 'Injuries',
        badgeText: `${numStr || raw} Injured`,
        description: `Reported Injuries from Flood Event`,
        variant: 'injury',
        isRelief: false,
        isDamage: true,
      };
    }

    if (HOUSEHOLDS_REGEX.test(rawLower) || impact.unit === 'households' || impact.subtype === 'AffectedHouseholds') {
      return {
        category: 'Affected Households',
        badgeText: `${numStr || raw} Households`,
        description: `Families & Households Inundated or Impacted`,
        variant: 'household',
        isRelief: false,
        isDamage: false,
      };
    }

    if (DISPLACED_REGEX.test(rawLower) || impact.unit === 'evacuees' || impact.subtype === 'DisplacedPersons') {
      return {
        category: 'Displaced Persons',
        badgeText: `${numStr || raw} Evacuees`,
        description: `Residents Evacuated to Safe Shelters`,
        variant: 'displaced',
        isRelief: false,
        isDamage: false,
      };
    }

    return {
      category: 'Affected Population',
      badgeText: `${numStr || raw} People`,
      description: `Total Population Directly Impacted`,
      variant: 'human',
      isRelief: false,
      isDamage: false,
    };
  }

  // 3. Structural Impact: Houses vs Farmland vs Infrastructure
  if (impactType === 'StructuralImpact' || HOUSES_REGEX.test(rawLower) || FARMLAND_REGEX.test(rawLower) || VILLAGES_REGEX.test(rawLower) || INFRA_REGEX.test(rawLower)) {
    if (HOUSES_REGEX.test(rawLower) || impact.unit === 'houses' || impact.subtype === 'DamagedHouses') {
      return {
        category: 'Inundated Houses',
        badgeText: `${numStr || raw} Houses`,
        description: `Residential Units Submerged or Damaged`,
        variant: 'structural',
        isRelief: false,
        isDamage: true,
      };
    }

    if (FARMLAND_REGEX.test(rawLower) || impact.unit === 'rai' || impact.subtype === 'SubmergedFarmland') {
      return {
        category: 'Inundated Farmland',
        badgeText: `${numStr || raw} Rai`,
        description: `Agricultural Cropland & Paddy Fields Submerged`,
        variant: 'farmland',
        isRelief: false,
        isDamage: true,
      };
    }

    if (VILLAGES_REGEX.test(rawLower) || impact.unit === 'villages' || impact.subtype === 'AffectedVillages') {
      return {
        category: 'Affected Villages',
        badgeText: `${numStr || raw} Villages`,
        description: `Communities or Villages Submerged or Isolated`,
        variant: 'village',
        isRelief: false,
        isDamage: false,
      };
    }

    if (INFRA_REGEX.test(rawLower) || impact.unit === 'infrastructure_points' || impact.subtype === 'DamagedInfrastructure') {
      return {
        category: 'Damaged Infrastructure',
        badgeText: `${numStr || raw} Sites`,
        description: `Damaged Roads, Bridges & Public Utilities`,
        variant: 'infra',
        isRelief: false,
        isDamage: true,
      };
    }

    return {
      category: 'Structural Damage',
      badgeText: numStr ? `${numStr} Units` : raw,
      description: `Structural & Public Facility Damage`,
      variant: 'structural',
      isRelief: false,
      isDamage: true,
    };
  }

  // 4. Hydrological Metric: Depth (cm/m) vs Discharge vs Rain
  if (impactType === 'HydrologicalMetric' || CM_REGEX.test(rawLower) || METER_REGEX.test(rawLower) || DISCHARGE_REGEX.test(rawLower) || RAINFALL_REGEX.test(rawLower)) {
    if (CM_REGEX.test(rawLower) || impact.unit === 'centimeters') {
      return {
        category: 'Water Depth',
        badgeText: `${numStr || raw} cm`,
        description: `Flood Water Depth Above Ground Level`,
        variant: 'hydro',
        isRelief: false,
        isDamage: false,
      };
    }

    if (METER_REGEX.test(rawLower) || impact.unit === 'meters') {
      return {
        category: 'Water Depth',
        badgeText: `${numStr || raw} m`,
        description: `Flood Water Inundation Depth`,
        variant: 'hydro',
        isRelief: false,
        isDamage: false,
      };
    }

    if (DISCHARGE_REGEX.test(rawLower) || impact.unit === 'cubic_meters_per_second') {
      return {
        category: 'River Discharge',
        badgeText: `${numStr || raw} m³/s`,
        description: `River / Channel Water Discharge Rate`,
        variant: 'hydro',
        isRelief: false,
        isDamage: false,
      };
    }

    if (RAINFALL_REGEX.test(rawLower) || impact.unit === 'millimeters') {
      return {
        category: 'Rainfall Accumulation',
        badgeText: `${numStr || raw} mm`,
        description: `Measured Cumulative Rainfall`,
        variant: 'hydro',
        isRelief: false,
        isDamage: false,
      };
    }

    return {
      category: 'Hydrological Metric',
      badgeText: numStr ? `${numStr} ${impact.unit || ''}` : raw,
      description: `Hydrological Disaster Parameter Measurement`,
      variant: 'hydro',
      isRelief: false,
      isDamage: false,
    };
  }

  // Fallback for unclassified impact
  return {
    category: impactType.replace(/Impact$/i, '') || 'Impact',
    badgeText: raw || (numStr ? `${numStr} ${impact.unit || ''}` : 'Recorded Evidence'),
    description: `Quantitative Disaster Evidence Record`,
    variant: 'neutral',
    isRelief: false,
    isDamage: false,
  };
}

/**
 * Detects whether an impact entity is locally referenced to the active location
 * or represents an event-wide cumulative aggregate across multiple locations.
 * @param {Object} impact - The impact entity
 * @param {Object} [activeLocation] - Currently focused / clicked location
 * @param {Array} [allLocations] - All flood locations associated with the event
 * @returns {Object} Scope metadata for UI rendering and academic clarity
 */
export function detectImpactScope(impact, activeLocation, allLocations = []) {
  const isMultiLocation = Array.isArray(allLocations) && allLocations.length > 1;
  const rawLower = (impact?.rawExpression || '').toLowerCase();

  // If no active location or single-site event, treat as site-specific
  if (!activeLocation) {
    return {
      isMultiLocation,
      isLocallyMatched: true,
      isOtherLocation: false,
      scopeType: 'site-specific',
      scopeBadge: 'Site Scope',
      scopeTag: 'Localized',
      scopeExplanation: 'Associated with this reported disaster event.',
    };
  }

  // 1. Direct Knowledge Graph link check via locationId / associatedLocation
  const locId = (activeLocation.id || activeLocation.nodeId || activeLocation.uri || '').replace(/^(res:|loc_)/, '');
  const impLocId = (impact?.locationId || '').replace(/^(res:|loc_)/, '');

  if (impLocId && locId) {
    if (impLocId === locId || impLocId.includes(locId) || locId.includes(impLocId)) {
      return {
        isMultiLocation,
        isLocallyMatched: true,
        isOtherLocation: false,
        scopeType: 'location-specific',
        scopeBadge: 'Site Match',
        scopeTag: 'Location-Specific',
        matchedKeyword: impact.locationName || activeLocation.nameEn,
        scopeExplanation: `Specifically attributed to ${impact.locationName || activeLocation.nameEn} in the knowledge graph.`,
      };
    } else {
      return {
        isMultiLocation,
        isLocallyMatched: false,
        isOtherLocation: true,
        scopeType: 'other-site',
        scopeBadge: `Other Site (${impact.locationName || 'External'})`,
        scopeTag: 'Other Site',
        otherLocationName: impact.locationName,
        scopeExplanation: `Attributed to ${impact.locationName || 'another hazard site'} in this report, not this coordinate.`,
      };
    }
  }

  // 2. Explicit scope flag from knowledge graph
  if (impact?.scope === 'EVENT_AGGREGATE') {
    return {
      isMultiLocation,
      isLocallyMatched: false,
      isOtherLocation: false,
      scopeType: 'event-aggregate',
      scopeBadge: isMultiLocation ? `Event Aggregate (${allLocations.length} Sites)` : 'Event-Wide Total',
      scopeTag: 'Event-Wide Total',
      scopeExplanation: `Cumulative figure across all ${allLocations.length || 'multiple'} affected sites in this report, not isolated solely to this single coordinate.`,
    };
  }

  // 3. Fallback: Semantic Token & Keyword Matching within raw expression
  const rawLocNames = [
    activeLocation.nameEn,
    activeLocation.nameTh,
    activeLocation.formattedAddress,
  ].filter(Boolean);

  let isLocallyMatched = false;
  let matchedKeyword = '';

  for (const name of rawLocNames) {
    const clean = name
      .replace(/\b(district|subdistrict|province|sub-district|amphoe|tambon|changwat)\b/gi, '')
      .trim()
      .toLowerCase();

    if (clean.length >= 3 && rawLower.includes(clean)) {
      isLocallyMatched = true;
      matchedKeyword = clean;
      break;
    }
  }

  if (isLocallyMatched) {
    return {
      isMultiLocation,
      isLocallyMatched: true,
      isOtherLocation: false,
      scopeType: 'locally-matched',
      scopeBadge: 'Site Match',
      scopeTag: 'Location-Specific',
      matchedKeyword,
      scopeExplanation: `Specifically references "${matchedKeyword}" within this disaster report.`,
    };
  }

  // 4. Check if the impact mentions another location in allLocations
  if (isMultiLocation) {
    for (const otherLoc of allLocations) {
      if (otherLoc === activeLocation) continue;
      const otherNames = [otherLoc.nameEn, otherLoc.nameTh].filter(Boolean);
      for (const oName of otherNames) {
        const clean = oName
          .replace(/\b(district|subdistrict|province|sub-district|amphoe|tambon|changwat)\b/gi, '')
          .trim()
          .toLowerCase();
        if (clean.length >= 3 && rawLower.includes(clean)) {
          return {
            isMultiLocation: true,
            isLocallyMatched: false,
            isOtherLocation: true,
            scopeType: 'other-site',
            scopeBadge: `Other Site (${otherLoc.nameEn || 'Other'})`,
            scopeTag: 'Other Site',
            otherLocationName: otherLoc.nameEn,
            scopeExplanation: `Specifically mentions ${otherLoc.nameEn}, not this coordinate.`,
          };
        }
      }
    }
  }

  // Single-location events default to site-specific if no conflict
  if (!isMultiLocation) {
    return {
      isMultiLocation: false,
      isLocallyMatched: true,
      isOtherLocation: false,
      scopeType: 'site-specific',
      scopeBadge: 'Site Scope',
      scopeTag: 'Localized',
      scopeExplanation: 'Directly associated with this reported flood site.',
    };
  }

  // Default multi-location without explicit site binding is event-wide aggregate
  return {
    isMultiLocation: true,
    isLocallyMatched: false,
    isOtherLocation: false,
    scopeType: 'event-aggregate',
    scopeBadge: `Event Aggregate (${allLocations.length} Sites)`,
    scopeTag: 'Event-Wide Total',
    scopeExplanation: `Cumulative figure reported across all ${allLocations.length} affected hazard sites in this report, not isolated solely to this single coordinate.`,
  };
}

/**
 * Categorizes an event's impacts for a specific clicked location
 * Separates site-specific impacts from event-wide aggregates and other site impacts.
 * @param {Array} impacts - All impacts of the flood event
 * @param {Object} activeLocation - Currently clicked / focused hazard site
 * @param {Array} allLocations - All hazard locations associated with the event
 * @returns {Object} Structured lists of impacts
 */
export function filterLocationImpacts(impacts = [], activeLocation, allLocations = []) {
  const siteSpecific = [];
  const eventAggregate = [];
  const otherSites = [];

  const isMulti = Array.isArray(allLocations) && allLocations.length > 1;

  for (const imp of impacts) {
    const scope = detectImpactScope(imp, activeLocation, allLocations);
    if (scope.isLocallyMatched) {
      siteSpecific.push({ ...imp, _scopeMeta: scope });
    } else if (scope.isOtherLocation) {
      otherSites.push({ ...imp, _scopeMeta: scope });
    } else {
      eventAggregate.push({ ...imp, _scopeMeta: scope });
    }
  }

  return {
    isMultiLocation: isMulti,
    siteSpecific,
    eventAggregate,
    otherSites,
    hasSiteSpecific: siteSpecific.length > 0,
    hasEventAggregate: eventAggregate.length > 0,
    hasOtherSites: otherSites.length > 0,
  };
}
