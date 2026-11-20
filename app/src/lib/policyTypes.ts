import { 
  Wind, Plane, CloudRain, Activity, HeartPulse, ShieldCheck 
} from 'lucide-react';

export interface PolicyTypeConfig {
  id: string;
  name: string;
  category: string;
  unit: string;
  threshold: number;
  condition: '>' | '<';
  icon: any;
  color: string;
  severityTiers: Array<{ limit: number; payout: number }>;
  sliderMax: number;
  sliderLabel: string[];
  requiredProof: string;
  agentRoles: string[];
  basePremium: number;
  description: string;
  coverage: number;
  duration: string;
  maxPayout: number;
}

export const POLICY_TYPES: Record<string, PolicyTypeConfig> = {
  HURRICANE: { 
    id: 'hurricane', name: 'Hurricane Guard', category: 'NAT-CAT', unit: 'mph', threshold: 100, condition: '>', 
    icon: Wind, color: '#3b82f6', 
    severityTiers: [{ limit: 100, payout: 0 }, { limit: 110, payout: 0.5 }, { limit: 130, payout: 1.0 }], 
    sliderMax: 160, sliderLabel: ['CALM', 'GALE', 'STORM', 'CAT 5'], 
    requiredProof: 'Property Deed & Geo-Tag', 
    agentRoles: ['NOAA Scout', 'Sat Verifier', 'News Bot'],
    basePremium: 150,
    description: 'Automated parametric insurance for hurricane damage. AI agents monitor NOAA weather data, satellite imagery, and news feeds. When wind speed exceeds threshold at your location, instant payout is triggered. No claim forms, no adjusters, no delays.',
    coverage: 450,
    duration: '12 months',
    maxPayout: 450
  },
  FLIGHT: { 
    id: 'flight', name: 'Flight Delay', category: 'TRAVEL', unit: 'min', threshold: 120, condition: '>', 
    icon: Plane, color: '#a855f7', 
    severityTiers: [{ limit: 120, payout: 0 }, { limit: 180, payout: 0.5 }, { limit: 240, payout: 1.0 }], 
    sliderMax: 240, sliderLabel: ['ON TIME', 'DELAYED', 'SEVERE', 'CANCEL'], 
    requiredProof: 'Boarding Pass Hash', 
    agentRoles: ['FlightAware', 'ATC Net', 'IATA Bot'],
    basePremium: 50,
    description: 'Get compensated instantly for flight delays. AI agents track real-time flight data from FlightAware, ATC networks, and IATA databases. Payout triggers automatically when your flight is delayed beyond threshold. Perfect for business travelers.',
    coverage: 150,
    duration: '1 trip',
    maxPayout: 150
  },
  CROP: { 
    id: 'crop', name: 'Agri-Drought', category: 'AGRI', unit: 'mm', threshold: 30, condition: '<', 
    icon: CloudRain, color: '#10b981', 
    severityTiers: [{ limit: 30, payout: 0 }, { limit: 15, payout: 0.5 }, { limit: 5, payout: 1.0 }], 
    sliderMax: 100, sliderLabel: ['ARID', 'DRY', 'NORMAL', 'WET'], 
    requiredProof: 'Soil IoT Logs', 
    agentRoles: ['Soil Sens', 'Sat Image', 'Met Office'],
    basePremium: 200,
    description: 'Protect your crops against drought conditions. AI agents monitor soil sensors, satellite moisture data, and meteorological offices. When rainfall drops below threshold during growing season, automatic compensation ensures you can sustain operations.',
    coverage: 600,
    duration: '6 months',
    maxPayout: 600
  },
  EARTHQUAKE: {
    id: 'earthquake', name: 'Earthquake Shield', category: 'NAT-CAT', unit: 'magnitude', threshold: 5.5, condition: '>',
    icon: Activity, color: '#ef4444',
    severityTiers: [{ limit: 5.5, payout: 0 }, { limit: 6.5, payout: 0.5 }, { limit: 7.5, payout: 1.0 }],
    sliderMax: 9, sliderLabel: ['MINOR', 'MODERATE', 'STRONG', 'MAJOR'],
    requiredProof: 'Property Ownership & Location Proof',
    agentRoles: ['USGS Monitor', 'Seismic Net', 'Geo Scanner'],
    basePremium: 180,
    description: 'Instant coverage for earthquake damage. AI agents monitor USGS seismic data and geological networks. Automatic payout when earthquake magnitude exceeds threshold in your region.',
    coverage: 540,
    duration: '12 months',
    maxPayout: 540
  },
  HEALTH: {
    id: 'health', name: 'Health Emergency', category: 'HEALTH', unit: 'days', threshold: 3, condition: '>',
    icon: HeartPulse, color: '#ec4899',
    severityTiers: [{ limit: 3, payout: 0 }, { limit: 7, payout: 0.5 }, { limit: 14, payout: 1.0 }],
    sliderMax: 30, sliderLabel: ['MINOR', 'MODERATE', 'SEVERE', 'CRITICAL'],
    requiredProof: 'Medical Records & ID Verification',
    agentRoles: ['Med Record AI', 'Hospital API', 'Insurance Bot'],
    basePremium: 120,
    description: 'Emergency hospitalization coverage. AI agents verify hospital admission records. Instant payout for extended hospital stays beyond threshold days.',
    coverage: 360,
    duration: '12 months',
    maxPayout: 360
  },
  CYBER: {
    id: 'cyber', name: 'Cyber Attack', category: 'BUSINESS', unit: 'severity', threshold: 7, condition: '>',
    icon: ShieldCheck, color: '#8b5cf6',
    severityTiers: [{ limit: 7, payout: 0 }, { limit: 8.5, payout: 0.5 }, { limit: 9.5, payout: 1.0 }],
    sliderMax: 10, sliderLabel: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
    requiredProof: 'Business Registration & Security Audit',
    agentRoles: ['Threat Intel', 'SIEM Monitor', 'Dark Web Bot'],
    basePremium: 250,
    description: 'Protection against cyber attacks and data breaches. AI agents monitor threat intelligence feeds and security systems. Instant compensation when security breach severity exceeds threshold.',
    coverage: 750,
    duration: '12 months',
    maxPayout: 750
  },
  FLOOD: {
    id: 'flood', name: 'Flood Protection', category: 'NAT-CAT', unit: 'cm', threshold: 50, condition: '>',
    icon: CloudRain, color: '#0ea5e9',
    severityTiers: [{ limit: 50, payout: 0 }, { limit: 100, payout: 0.5 }, { limit: 200, payout: 1.0 }],
    sliderMax: 300, sliderLabel: ['NORMAL', 'WARNING', 'ALERT', 'CRITICAL'],
    requiredProof: 'Property Deed & Elevation Certificate',
    agentRoles: ['River Monitor', 'Weather Sat', 'Hydro Sensor'],
    basePremium: 175,
    description: 'Comprehensive flood damage coverage. AI agents track river levels, rainfall data, and flood forecasts. Automatic payout when water levels exceed threshold.',
    coverage: 525,
    duration: '12 months',
    maxPayout: 525
  },
  LIVESTOCK: {
    id: 'livestock', name: 'Livestock Loss', category: 'AGRI', unit: 'temp', threshold: 40, condition: '>',
    icon: Activity, color: '#f59e0b',
    severityTiers: [{ limit: 40, payout: 0 }, { limit: 43, payout: 0.5 }, { limit: 45, payout: 1.0 }],
    sliderMax: 50, sliderLabel: ['NORMAL', 'WARM', 'HOT', 'EXTREME'],
    requiredProof: 'Farm License & Livestock Registry',
    agentRoles: ['Weather API', 'Temp Sensor', 'Vet Network'],
    basePremium: 160,
    description: 'Protection for livestock during extreme heat. AI agents monitor temperature sensors and weather conditions. Automatic payout when temperatures exceed safe thresholds.',
    coverage: 480,
    duration: '6 months',
    maxPayout: 480
  },
};

export const HYPERION_TOKEN = {
  name: 'HYPERION',
  symbol: 'HYPR',
  icon: '🛡️',
  description: 'The official governance and rewards token of Project Hyperion. Earn HYPR by purchasing insurance policies and participate in protocol decisions.',
  rewardTier: [
    { policies: 1, reward: 100, label: 'Bronze Shield' },
    { policies: 5, reward: 500, label: 'Silver Shield' },
    { policies: 10, reward: 2000, label: 'Gold Shield' },
    { policies: 20, reward: 10000, label: 'Diamond Shield' },
    { policies: 50, reward: 30000, label: 'Legendary Shield' }
  ],
  benefits: [
    '🗳️ Governance voting rights on protocol upgrades',
    '💰 Reduced premiums (5% per 1000 HYPR held)',
    '⚡ Priority claim processing',
    '🎁 Exclusive airdrops and bonuses',
    '💎 Staking rewards up to 15% APY'
  ]
};
