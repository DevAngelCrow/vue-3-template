export interface Country {
  id?: string;
  name: string;
  abbreviation: string;
  active: boolean;
  code: string;
  iso2?: string;
  phone_code: string;
  phone_mask?: string | null;
}
