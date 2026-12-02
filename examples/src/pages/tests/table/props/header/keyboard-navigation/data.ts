export type Employee = {
  id: number;
  firstName: string;
  lastName: string;
  department: string;
  team: string;
  country: string;
  city: string;
  street: string;
  email: string;
  phone: string;
  salary: number;
  age: number;
  startYear: number;
};

const firstNames = ['Ann', 'Bob', 'Cleo', 'Dan', 'Eve', 'Finn', 'Gus', 'Hana'];
const lastNames = ['Ames', 'Byrd', 'Cole', 'Diaz', 'Ezra', 'Ford', 'Gray'];
const departments = ['Sales', 'IT', 'HR', 'Marketing', 'Finance'];
const teams = ['Alpha', 'Beta', 'Gamma', 'Delta'];
const places = [
  ['UK', 'London'],
  ['France', 'Paris'],
  ['Germany', 'Berlin'],
  ['Italy', 'Rome'],
  ['Spain', 'Madrid'],
  ['Romania', 'Cluj'],
];

export function makeEmployees(count: number): Employee[] {
  return Array.from({ length: count }, (_, i) => {
    const [country, city] = places[(i * 7) % places.length];
    const firstName = firstNames[i % firstNames.length];
    const lastName = lastNames[(i * 3) % lastNames.length];
    return {
      id: i + 1,
      firstName,
      lastName,
      department: departments[(i * 5) % departments.length],
      team: teams[(i * 11) % teams.length],
      country,
      city,
      street: `${(i * 13) % 200} Main Street`,
      email: `${firstName}.${lastName}${i}@example.com`.toLowerCase(),
      phone: `+40 7${String(10000000 + ((i * 7919) % 89999999)).slice(0, 8)}`,
      salary: 30000 + ((i * 7919) % 90) * 1000,
      age: 20 + ((i * 31) % 45),
      startYear: 2000 + ((i * 17) % 26),
    };
  });
}
