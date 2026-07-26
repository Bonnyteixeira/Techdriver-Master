export interface VehicleCategory {
  id: string;
  name: string;
  description: string;
  maxPassengers: number;
  icon: string;
}

export const vehicleCategories: VehicleCategory[] = [
  { id: 'economy', name: 'Econômico', description: 'Carros compactos', maxPassengers: 4, icon: 'car' },
  { id: 'comfort', name: 'Conforto', description: 'Carros sedan', maxPassengers: 4, icon: 'car' },
  { id: 'suv', name: 'SUV', description: 'Veículos utilitários', maxPassengers: 6, icon: 'car' },
  { id: 'van', name: 'Van', description: 'Vans e utilitários', maxPassengers: 10, icon: 'car' },
  { id: 'moto', name: 'Mototáxi', description: 'Motocicletas', maxPassengers: 1, icon: 'motorcycle' },
];
