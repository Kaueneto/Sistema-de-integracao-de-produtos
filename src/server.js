import { app } from './app.js';
import { initializeDatabase } from './db/database.js';
import { createProductsApi } from './products-api.js';

const PORT = Number(process.env.PORT) || 3000;

const startServer = () => {
  app.listen(PORT, () => {
    console.log(`Sistema de Produtos disponível em http://localhost:${PORT}`);
  });
};

try {
  await initializeDatabase();
  startServer();
  if (process.env.GRUPO5_REST_TOKEN?.trim()) {
    const port = Number(process.env.GRUPO5_REST_PORT || 3001);
    createProductsApi(process.env.GRUPO5_REST_TOKEN).listen(port, '127.0.0.1', () => {
      console.log(`API de Produtos disponível em http://127.0.0.1:${port}/api/v1/produtos`);
    }).on('error', (error) => console.error('Falha ao iniciar a API de Produtos:', error.message));
  }
} catch (error) {
  console.error('Falha ao iniciar o PostgreSQL do Grupo 3:', error.message);
  process.exitCode = 1;
}
