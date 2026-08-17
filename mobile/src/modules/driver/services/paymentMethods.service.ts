import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type BankAccountType = 'CORRENTE' | 'POUPANCA';
export type PixKeyType = 'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM';

export interface BankAccount {
  id: string;
  bankCode: string | null;
  bankName: string;
  accountType: BankAccountType;
  agency: string;
  account: string;
  accountDigit: string | null;
  holderName: string;
  holderCpf: string;
  isPrincipal: boolean;
  createdAt: string;
}

export interface PixKey {
  id: string;
  keyType: PixKeyType;
  keyValue: string;
  isPrincipal: boolean;
  createdAt: string;
}

export interface CreateBankAccountInput {
  bankCode?: string;
  bankName: string;
  accountType: BankAccountType;
  agency: string;
  account: string;
  accountDigit?: string;
  holderName: string;
  holderCpf: string;
}

export interface CreatePixKeyInput {
  keyType: PixKeyType;
  keyValue: string;
}

export const paymentMethodsService = {
  async listBankAccounts(): Promise<BankAccount[]> {
    const { data } = await api.get(Endpoints.DRIVER_BANK_ACCOUNTS);
    return data.data;
  },
  async createBankAccount(input: CreateBankAccountInput): Promise<BankAccount> {
    const { data } = await api.post(Endpoints.DRIVER_BANK_ACCOUNTS, input);
    return data.data;
  },
  async updateBankAccount(id: string, input: Partial<CreateBankAccountInput>): Promise<BankAccount> {
    const { data } = await api.patch(Endpoints.DRIVER_BANK_ACCOUNT_BY_ID(id), input);
    return data.data;
  },
  async deleteBankAccount(id: string): Promise<void> {
    await api.delete(Endpoints.DRIVER_BANK_ACCOUNT_BY_ID(id));
  },
  async setPrincipalBankAccount(id: string): Promise<BankAccount> {
    const { data } = await api.patch(Endpoints.DRIVER_BANK_ACCOUNT_PRINCIPAL(id));
    return data.data;
  },

  async listPixKeys(): Promise<PixKey[]> {
    const { data } = await api.get(Endpoints.DRIVER_PIX_KEYS);
    return data.data;
  },
  async createPixKey(input: CreatePixKeyInput): Promise<PixKey> {
    const { data } = await api.post(Endpoints.DRIVER_PIX_KEYS, input);
    return data.data;
  },
  async updatePixKey(id: string, input: Partial<CreatePixKeyInput>): Promise<PixKey> {
    const { data } = await api.patch(Endpoints.DRIVER_PIX_KEY_BY_ID(id), input);
    return data.data;
  },
  async deletePixKey(id: string): Promise<void> {
    await api.delete(Endpoints.DRIVER_PIX_KEY_BY_ID(id));
  },
  async setPrincipalPixKey(id: string): Promise<PixKey> {
    const { data } = await api.patch(Endpoints.DRIVER_PIX_KEY_PRINCIPAL(id));
    return data.data;
  },
};
