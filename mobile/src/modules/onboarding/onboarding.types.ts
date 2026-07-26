export type Country = { id: string; name: string; code: string; flag: string };
export type State = { id: string; name: string; code: string };
export type City = { id: string; name: string; franchiseId: string | null };

export type OnboardingLocation = {
  country: Country | null;
  state: State | null;
  city: City | null;
};
