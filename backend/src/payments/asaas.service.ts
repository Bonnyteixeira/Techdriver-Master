import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export interface AsaasCustomer {
  id: string;
  name: string;
  cpfCnpj: string;
  email?: string;
  phone?: string;
}

export interface AsaasPayment {
  id: string;
  status: string;
  value: number;
  netValue?: number;
  billingType: string;
  pixQrCode?: { encodedImage: string; payload: string };
  bankSlipUrl?: string;
  identificationField?: string;
  dueDate?: string;
}

export interface CreateAsaasPaymentDto {
  customerId: string;
  billingType: 'PIX' | 'CREDIT_CARD' | 'DEBIT_CARD' | 'BOLETO';
  value: number;
  dueDate: string;
  description?: string;
  externalReference?: string;
}

@Injectable()
export class AsaasService {
  private readonly logger = new Logger(AsaasService.name);
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly dryRun: boolean;

  constructor(private readonly config: ConfigService) {
    this.apiKey = this.config.get<string>('ASAAS_API_KEY', '');
    const sandbox = this.config.get<string>('ASAAS_SANDBOX', 'true') !== 'false';
    this.baseUrl = sandbox
      ? 'https://sandbox.asaas.com/api/v3'
      : 'https://api.asaas.com/api/v3';
    this.dryRun = !this.apiKey;
    if (this.dryRun) {
      this.logger.warn('ASAAS_API_KEY não configurado — operando em modo dry-run (mock IDs)');
    }
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (this.dryRun) {
      this.logger.warn(`[DRY-RUN] ${method} ${path}`);
      return { id: `dry_${Date.now()}`, status: 'MOCK' } as unknown as T;
    }
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'access_token': this.apiKey,
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Asaas ${method} ${path} → ${res.status}: ${err}`);
    }
    return res.json() as Promise<T>;
  }

  async createCustomer(data: { name: string; cpfCnpj: string; email?: string; phone?: string }): Promise<AsaasCustomer> {
    return this.request<AsaasCustomer>('POST', '/customers', data);
  }

  async getCustomer(id: string): Promise<AsaasCustomer> {
    return this.request<AsaasCustomer>('GET', `/customers/${id}`);
  }

  async createPayment(dto: CreateAsaasPaymentDto): Promise<AsaasPayment> {
    const payment = await this.request<AsaasPayment>('POST', '/payments', dto);
    if (this.dryRun && dto.billingType === 'BOLETO') {
      return { ...payment, bankSlipUrl: `https://sandbox.asaas.com/dry-run/${payment.id}`, identificationField: `00000.00000 00000.000000 00000.000000 0 00000000000000`, dueDate: dto.dueDate };
    }
    return payment;
  }

  async getPayment(id: string): Promise<AsaasPayment> {
    return this.request<AsaasPayment>('GET', `/payments/${id}`);
  }

  async getPixQrCode(paymentId: string): Promise<{ encodedImage: string; payload: string }> {
    if (this.dryRun) {
      return { encodedImage: 'dry_run_qr_base64', payload: `00020126360014br.gov.bcb.pix0114dry_${paymentId}` };
    }
    return this.request<{ encodedImage: string; payload: string }>('GET', `/payments/${paymentId}/pixQrCode`);
  }

  async refundPayment(id: string): Promise<AsaasPayment> {
    return this.request<AsaasPayment>('POST', `/payments/${id}/refund`);
  }

  async transferToDriver(data: { value: number; pixKey: string; pixKeyType: string; description?: string }): Promise<{ id: string; status: string }> {
    if (this.dryRun) {
      this.logger.warn(`[DRY-RUN] Transferência de R$ ${data.value} para ${data.pixKey}`);
      return { id: `dry_transfer_${Date.now()}`, status: 'MOCK' };
    }
    return this.request<{ id: string; status: string }>('POST', '/transfers', {
      value: data.value,
      pixAddressKey: data.pixKey,
      pixAddressKeyType: data.pixKeyType,
      description: data.description,
    });
  }
}
