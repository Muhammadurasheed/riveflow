import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { StructuredLoggerService } from '../../common/logger/structured-logger.service';

export interface KoraBankItem {
  name: string;
  slug: string;
  code: string;
  country: string;
}

export interface KoraMobileMoneyItem {
  name: string;
  slug: string;
  code: string;
  country: string;
}

export interface ResolvedPayeeAccount {
  accountName: string;
  bankCode: string;
  bankName?: string;
  accountNumber: string;
}

interface KoraEnvelope<T> {
  status: boolean;
  message: string;
  data: T;
}

/**
 * Sole module allowed to communicate with Kora APIs (GEMINI.md & docs/KORA_NOTES.md).
 */
@Injectable()
export class PaymentsService {
  private readonly baseUrl: string;

  constructor(private readonly logger: StructuredLoggerService) {
    this.baseUrl = (process.env.KORA_BASE_URL ?? 'https://api.korapay.com').replace(/\/+$/, '');
  }

  private getSecretKey(): string {
    const key = process.env.KORA_SECRET_KEY;
    if (!key || key === 'sk_test_replace_me') {
      throw new ServiceUnavailableException({
        code: 'KORA_NOT_CONFIGURED',
        message: 'Kora sandbox credentials are not configured yet.',
      });
    }
    return key;
  }

  private async requestKora<T>(
    path: string,
    init: { method: 'GET' | 'POST'; body?: unknown; usePublicKey?: boolean },
  ): Promise<T> {
    const token = init.usePublicKey
      ? process.env.KORA_PUBLIC_KEY ?? this.getSecretKey()
      : this.getSecretKey();

    const maxAttempts = init.method === 'GET' ? 2 : 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(`${this.baseUrl}${path}`, {
          method: init.method,
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
          signal: AbortSignal.timeout(10_000),
        });

        const json = (await res.json()) as KoraEnvelope<T>;
        if (!res.ok || !json.status) {
          this.logger.warn('kora_api_rejected', {
            path,
            httpStatus: res.status,
            message: json?.message,
          });
          throw new BadRequestException({
            code: 'KORA_REQUEST_FAILED',
            message: json?.message || 'Could not verify with Kora right now.',
          });
        }
        return json.data;
      } catch (err) {
        lastError = err;
        if (err instanceof BadRequestException || err instanceof ServiceUnavailableException) {
          throw err;
        }
        if (attempt < maxAttempts) {
          await new Promise((r) => setTimeout(r, 250 * attempt));
        }
      }
    }

    this.logger.error('kora_network_error', {
      path,
      error: lastError instanceof Error ? lastError.message : String(lastError),
    });
    throw new ServiceUnavailableException({
      code: 'KORA_UNREACHABLE',
      message: 'Could not reach Kora right now. Please try again shortly.',
    });
  }

  async listBanks(countryCode = 'NG'): Promise<KoraBankItem[]> {
    return this.requestKora<KoraBankItem[]>(
      `/merchant/api/v1/misc/banks?countryCode=${encodeURIComponent(countryCode)}`,
      { method: 'GET' },
    );
  }

  async listMobileMoney(countryCode = 'KE'): Promise<KoraMobileMoneyItem[]> {
    return this.requestKora<KoraMobileMoneyItem[]>(
      `/merchant/api/v1/misc/mobile-money?countryCode=${encodeURIComponent(countryCode)}`,
      { method: 'GET' },
    );
  }

  async resolveBankAccount(
    bankCode: string,
    accountNumber: string,
    countryCode = 'NG',
  ): Promise<ResolvedPayeeAccount> {
    const data = await this.requestKora<{
      bank_name: string;
      bank_code: string;
      account_number: string;
      account_name: string;
    }>('/merchant/api/v1/misc/banks/resolve', {
      method: 'POST',
      body: { bank: bankCode, account: accountNumber, currency: countryCode },
    });

    return {
      accountName: data.account_name,
      bankCode: data.bank_code,
      bankName: data.bank_name,
      accountNumber: data.account_number,
    };
  }

  async resolveMobileMoney(
    mobileMoneyCode: string,
    phoneNumber: string,
    countryCode = 'GH',
  ): Promise<ResolvedPayeeAccount> {
    const data = await this.requestKora<{
      mobile_money_operator: string;
      mobile_money_code: string;
      phone_number: string;
      account_name: string;
    }>('/merchant/api/v1/misc/mobile-money/resolve', {
      method: 'POST',
      body: { mobileMoneyCode, phoneNumber, currency: countryCode },
    });

    return {
      accountName: data.account_name,
      bankCode: data.mobile_money_code,
      bankName: data.mobile_money_operator,
      accountNumber: data.phone_number,
    };
  }
}
