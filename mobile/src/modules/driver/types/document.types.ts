export type DocumentStatus = 'pending' | 'under_review' | 'approved' | 'rejected' | 'expired';

export interface DriverDocument {
  id: string;
  type: string;
  label: string;
  status: DocumentStatus;
  expiresAt?: string;
  uploadedAt?: string;
  url?: string;
}
