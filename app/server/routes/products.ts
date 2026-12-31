// Named systems: the 66 products (screens 13, 14, 15, 16 and step 5 of 12). Owned by builder C1 from now on.
// Data: server/data/products.json and companies/<id>/named.json, both written by tools/seed-products.ts from
// design/named-systems.json.
//   GET /products        ProductsAnswer
//   GET /products/:id    { product: Product }, 404
import { defineRoutes, HttpError } from '../context';
import { readSeed } from '../data';
import type { ProductsAnswer } from '../../shared/types';

export default defineRoutes((router, { store }) => {
  const products = () => store.slot('products', () => readSeed<ProductsAnswer>('products.json')).get();

  router.get('/products', (_req, res) => {
    res.json(products());
  });

  router.get('/products/:id', (req, res) => {
    const product = products().groups.flatMap((g) => g.products).find((p) => p.id === req.params.id);
    if (!product) throw new HttpError(404, 'There is no such product.');
    res.json({ product });
  });
});
