import { DataSource, DataSourceOptions } from 'typeorm';
import * as dotenv from 'dotenv';
import { join } from 'path';

dotenv.config();

export const typeOrmConfig: DataSourceOptions = {
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USERNAME || 'techdriver',
  password: process.env.DB_PASSWORD || 'techdriver_password',
  database: process.env.DB_NAME || 'techdriver_db',
  entities: [join(__dirname, '..', '**', '*.entity{.ts,.js}')],
  migrations: [join(__dirname, 'migrations', '*{.ts,.js}')],
  synchronize: false,
  logging: process.env.NODE_ENV === 'development',
};

// DataSource exportado para o CLI do TypeORM (migration:generate / migration:run)
const AppDataSource = new DataSource(typeOrmConfig);
export default AppDataSource;
