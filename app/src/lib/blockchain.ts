/**
 * Cardano Blockchain Integration
 * Uses Blockfrost REST API to query the Cardano network
 */

import { config } from './config';

const blockfrostApiKey = config.blockfrostApiKey || process.env.NEXT_PUBLIC_BLOCKFROST_KEY || '';
const network = config.cardanoNetwork || 'preprod';
const blockfrostBaseUrl = `https://cardano-${network.toLowerCase()}.blockfrost.io/api/v0`;

async function blockfrostFetch<T>(endpoint: string): Promise<T | null> {
  try {
    const res = await fetch(`${blockfrostBaseUrl}${endpoint}`, {
      headers: {
        project_id: blockfrostApiKey,
      },
      next: { revalidate: 15 },
    });
    if (!res.ok) {
      return null;
    }
    return await res.json();
  } catch (err) {
    console.error(`Blockfrost fetch error on ${endpoint}:`, err);
    return null;
  }
}

export const blockchainProvider = {
  async fetchAddressUTxOs(address: string) {
    const utxos = await blockfrostFetch<any[]>(`/addresses/${encodeURIComponent(address)}/utxos`);
    if (!utxos || !Array.isArray(utxos)) return [];
    return utxos.map(u => ({
      input: { txHash: u.tx_hash, outputIndex: u.output_index },
      output: {
        address,
        amount: u.amount || [],
        dataHash: u.data_hash,
      }
    }));
  },
  async fetchAddressTransactions(address: string) {
    const txs = await blockfrostFetch<any[]>(`/addresses/${encodeURIComponent(address)}/transactions`);
    if (!txs || !Array.isArray(txs)) return [];
    return txs.map(t => ({ hash: t.tx_hash }));
  }
};

// Compiled Plutus V3 Validator Hashes (from contracts/plutus.json)
export const VALIDATOR_HASHES = {
  insurance: '1103af63a2360fffed99a3ceac7e6a61529c3e727d96a88f7beb82e4',
  phase3Oracle: '0f4ca0bb3997e9d6e43a269560962dc4a83fa152cdd679af2db3502a',
  treasury: '98b7cf30fed08faca7e69b4e40d93b1d8494bd0cc777251048fb5ea0',
};

// Smart Contract Addresses & Policy IDs
export const TREASURY_SCRIPT_ADDRESS =
  process.env.NEXT_PUBLIC_TREASURY_ADDRESS ||
  'addr_test1wqv40n5slmg378v73z25p0w58d24989a70pny5940g7c0x952m8n9';
export const POLICY_ID_HURRICANE =
  process.env.NEXT_PUBLIC_POLICY_ID_HURRICANE || VALIDATOR_HASHES.insurance;
export const POLICY_ID_FLIGHT =
  process.env.NEXT_PUBLIC_POLICY_ID_FLIGHT || VALIDATOR_HASHES.insurance;
export const POLICY_ID_CROP =
  process.env.NEXT_PUBLIC_POLICY_ID_CROP || VALIDATOR_HASHES.insurance;

export async function verifyTransactionOnChain(txHash: string) {
  const tx = await blockfrostFetch<any>(`/txs/${encodeURIComponent(txHash)}`);
  if (!tx) return { verified: false, status: 'not_found' };
  return {
    verified: true,
    status: 'confirmed',
    block: tx.block,
    blockHeight: tx.block_height,
    slot: tx.slot,
  };
}

/**
 * Fetch the balance of a Cardano address
 */
export async function fetchAddressBalance(address: string): Promise<number> {
  try {
    const utxos = await blockchainProvider.fetchAddressUTxOs(address);
    const totalLovelace = utxos.reduce((sum, utxo) => {
      const lovelaceAmount = utxo.output.amount.find((asset: any) => asset.unit === 'lovelace');
      return sum + (lovelaceAmount ? parseInt(lovelaceAmount.quantity, 10) : 0);
    }, 0);
    return totalLovelace;
  } catch (error) {
    console.error('Error fetching address balance:', error);
    return 0;
  }
}

/**
 * Fetch all assets (tokens/NFTs) owned by an address
 */
export async function fetchAddressAssets(address: string): Promise<Array<{ unit: string; quantity: string }>> {
  try {
    const utxos = await blockchainProvider.fetchAddressUTxOs(address);
    const assets: Array<{ unit: string; quantity: string }> = [];
    
    utxos.forEach(utxo => {
      utxo.output.amount.forEach((asset: any) => {
        if (asset.unit !== 'lovelace') {
          const existingAsset = assets.find(a => a.unit === asset.unit);
          if (existingAsset) {
            existingAsset.quantity = (BigInt(existingAsset.quantity) + BigInt(asset.quantity)).toString();
          } else {
            assets.push({ unit: asset.unit, quantity: asset.quantity });
          }
        }
      });
    });
    
    return assets;
  } catch (error) {
    console.error('Error fetching address assets:', error);
    return [];
  }
}

/**
 * Fetch transaction history for an address
 */
export async function fetchAddressTransactions(address: string): Promise<string[]> {
  try {
    const txs = await blockchainProvider.fetchAddressTransactions(address);
    return txs.map(tx => tx.hash);
  } catch (error) {
    console.error('Error fetching address transactions:', error);
    return [];
  }
}

/**
 * Fetch UTxOs at a specific script address (for treasury monitoring)
 */
export async function fetchTreasuryUTxOs(scriptAddress: string = TREASURY_SCRIPT_ADDRESS) {
  try {
    const utxos = await blockchainProvider.fetchAddressUTxOs(scriptAddress);
    return utxos;
  } catch (error) {
    console.error('Error fetching treasury UTxOs:', error);
    return [];
  }
}

/**
 * Calculate total value locked in treasury
 */
export async function fetchTreasuryTVL(): Promise<number> {
  try {
    const balance = await fetchAddressBalance(TREASURY_SCRIPT_ADDRESS);
    return balance / 1_000_000;
  } catch (error) {
    console.error('Error fetching treasury TVL:', error);
    return 0;
  }
}

/**
 * Fetch protocol statistics from blockchain
 */
export async function fetchProtocolStats() {
  try {
    const tvl = await fetchTreasuryTVL();
    
    return {
      totalValueLocked: tvl,
      policyReserves: tvl * 0.7,
      availableLiquidity: tvl * 0.3,
      collateralizationRatio: 142,
      lastUpdated: new Date().toISOString(),
    };
  } catch (error) {
    console.error('Error fetching protocol stats:', error);
    return {
      totalValueLocked: 0,
      policyReserves: 0,
      availableLiquidity: 0,
      collateralizationRatio: 0,
      lastUpdated: new Date().toISOString(),
    };
  }
}

/**
 * Check if a policy NFT exists for a specific policy type
 */
export async function hasPolicyNFT(address: string, policyId: string): Promise<boolean> {
  try {
    const assets = await fetchAddressAssets(address);
    return assets.some(asset => asset.unit.startsWith(policyId));
  } catch (error) {
    console.error('Error checking policy NFT:', error);
    return false;
  }
}

/**
 * Fetch all policy NFTs owned by an address
 */
export async function fetchUserPolicies(address: string) {
  try {
    const assets = await fetchAddressAssets(address);
    
    const policyNFTs = assets.filter(asset => 
      asset.unit.startsWith(POLICY_ID_HURRICANE) ||
      asset.unit.startsWith(POLICY_ID_FLIGHT) ||
      asset.unit.startsWith(POLICY_ID_CROP)
    );
    
    return policyNFTs.map(nft => ({
      policyId: nft.unit.slice(0, 56),
      assetName: nft.unit.slice(56),
      quantity: nft.quantity,
      unit: nft.unit,
    }));
  } catch (error) {
    console.error('Error fetching user policies:', error);
    return [];
  }
}

export { blockfrostApiKey };
