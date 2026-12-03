export interface ProfileNationality {
  id: string;
  name: string;
  abbreviation: string;
  code: string;
  active: boolean;
  iso2: string;
  phone_code: string;
}

export interface ProfileDetails {
  email: string;
  user_name: string;
  first_name: string | null;
  middle_name: string | null;
  last_name: string | null;
  id_marital_status: string | null;
  birth_date: string | null;
  nationalities: ProfileNationality[] | null;
  id_gender: string | null;
  phone_number: string | null;
  id_status: string;
  document_type: {
    id: string;
    name: string;
    description: string;
    mask: string;
    active: boolean;
  } | null;
  document: {
    id?: string;
    document_number?: string;
    description?: string;
    active?: boolean;
  } | null;
  country: {
    id: string;
    name: string;
    code: string;
    abbreviation: string;
    active: boolean;
    iso2: string;
    phone_code: string;
  } | null;
  geographic_division_type: {
    id: string;
    name: string;
    active: boolean;
  } | null;
  geographic_division: {
    id: string;
    name: string;
    active: boolean;
  } | null;
  street: string | null;
  street_number: string | null;
  house_number: string | null;
  neighborhood: string | null;
  block: string | null;
  pathway: string | null;
  current: boolean | null;
  id_profile: string;
  id_people: string;
  id_address: string | null;
  profile_img: string | null;
}
