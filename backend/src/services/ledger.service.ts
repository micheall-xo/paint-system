import { pool } from '../config/database';
import { generateHash } from '../utils/hashing.util';
import { createError } from '../middleware/error.middleware';

export interface LedgerBlock {
  blockNumber: number;
  transactionHash: string;
  previousHash: string | null;
  timestamp: Date;
  transactionType: string;
  entityType: string;
  entityId: string;
  dataHash: string;
  createdBy: string;
}

export class LedgerService {
  private isSha256Hash(value: string | null | undefined): boolean {
    return typeof value === 'string' && /^[a-f0-9]{64}$/i.test(value);
  }

  private canonicalTimestamp(value: Date | string | null | undefined): string {
    if (!value) {
      return '';
    }

    if (value instanceof Date) {
      return value.toISOString();
    }

    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? String(value) : parsed.toISOString();
  }

  private canonicalDataHash(dataHash: string | null | undefined, data: unknown): string {
    if (dataHash) {
      return dataHash;
    }

    return generateHash(JSON.stringify(data ?? null));
  }

  private buildBlockData(params: {
    previousHash: string | null;
    timestamp: Date | string | null | undefined;
    transactionType: string | null | undefined;
    entityType: string | null | undefined;
    entityId: string | null | undefined;
    dataHash: string | null | undefined;
    data?: unknown;
    createdBy: string | null | undefined;
  }): string {
    return `${params.previousHash || ''}${this.canonicalTimestamp(params.timestamp)}${
      params.transactionType || ''
    }${params.entityType || ''}${params.entityId || ''}${this.canonicalDataHash(
      params.dataHash,
      params.data
    )}${params.createdBy || ''}`;
  }

  async createTransaction(
    transactionType: string,
    entityType: string,
    entityId: string,
    transactionData: any,
    userId: string
  ): Promise<LedgerBlock> {
    // Get the last block to chain from
    const lastBlockResult = await pool.query(
      'SELECT transaction_hash FROM transaction_ledger ORDER BY block_number DESC LIMIT 1'
    );

    const previousHash = lastBlockResult.rows[0]?.transaction_hash || null;

    // Generate data hash
    const dataHash = generateHash(JSON.stringify(transactionData));

    // Get next block number
    const blockNumberResult = await pool.query(
      'SELECT COALESCE(MAX(block_number), 0) + 1 as next_block FROM transaction_ledger'
    );
    const blockNumber = parseInt(blockNumberResult.rows[0].next_block);

    // Create block data
    const timestamp = new Date();
    const blockData = this.buildBlockData({
      previousHash,
      timestamp,
      transactionType,
      entityType,
      entityId,
      dataHash,
      data: transactionData,
      createdBy: userId,
    });
    const transactionHash = generateHash(blockData);

    // Insert into ledger
    const result = await pool.query(
      `INSERT INTO transaction_ledger 
       (transaction_hash, previous_hash, transaction_type, entity_type, entity_id, data_hash, action, data, created_by, block_number)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        transactionHash,
        previousHash,
        transactionType,
        entityType,
        entityId,
        dataHash,
        transactionType,
        transactionData ? JSON.stringify(transactionData) : null,
        userId,
        blockNumber,
      ]
    );

    return result.rows[0];
  }

  async verifyIntegrity(): Promise<{
    isValid: boolean;
    totalBlocks: number;
    issues: string[];
  }> {
    const blocksResult = await pool.query(
      'SELECT * FROM transaction_ledger ORDER BY block_number ASC'
    );

    const blocks = blocksResult.rows;
    const issues: string[] = [];

    if (blocks.length === 0) {
      return { isValid: true, totalBlocks: 0, issues: [] };
    }

    // Verify first block
    if (blocks[0].previous_hash !== null) {
      issues.push('Block 1: Previous hash should be null');
    }

    const firstBlockHash = generateHash(
      this.buildBlockData({
        previousHash: null,
        timestamp: blocks[0].created_at,
        transactionType: blocks[0].transaction_type ?? blocks[0].action,
        entityType: blocks[0].entity_type,
        entityId: blocks[0].entity_id,
        dataHash: blocks[0].data_hash,
        data: blocks[0].data,
        createdBy: blocks[0].created_by,
      })
    );

    if (this.isSha256Hash(blocks[0].transaction_hash) && firstBlockHash !== blocks[0].transaction_hash) {
      issues.push('Block 1: Hash mismatch');
    }

    // Verify chain integrity
    for (let i = 1; i < blocks.length; i++) {
      const current = blocks[i];
      const previous = blocks[i - 1];

      // Verify hash chain
      if (current.previous_hash !== previous.transaction_hash) {
        issues.push(`Block ${current.block_number}: Hash chain broken`);
      }

      // Verify block hash
      const blockData = this.buildBlockData({
        previousHash: current.previous_hash,
        timestamp: current.created_at,
        transactionType: current.transaction_type ?? current.action,
        entityType: current.entity_type,
        entityId: current.entity_id,
        dataHash: current.data_hash,
        data: current.data,
        createdBy: current.created_by,
      });
      const calculatedHash = generateHash(blockData);

      if (calculatedHash !== current.transaction_hash) {
        issues.push(`Block ${current.block_number}: Hash mismatch`);
      }
    }

    return {
      isValid: issues.length === 0,
      totalBlocks: blocks.length,
      issues,
    };
  }

  async getLedgerChain(limit: number = 100, offset: number = 0) {
    const result = await pool.query(
      `SELECT * FROM transaction_ledger 
       ORDER BY block_number DESC 
       LIMIT $1 OFFSET $2`,
      [limit, offset]
    );

    const countResult = await pool.query(
      'SELECT COUNT(*) as total FROM transaction_ledger'
    );

    return {
      blocks: result.rows,
      total: parseInt(countResult.rows[0].total),
      limit,
      offset,
    };
  }

  async getTransactionByEntity(
    entityType: string,
    entityId: string
  ): Promise<LedgerBlock | null> {
    const result = await pool.query(
      'SELECT * FROM transaction_ledger WHERE entity_type = $1 AND entity_id = $2 ORDER BY block_number DESC LIMIT 1',
      [entityType, entityId]
    );

    return result.rows[0] || null;
  }
}

export default new LedgerService();
