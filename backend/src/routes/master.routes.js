import { Router } from 'express';
import {
  createBom,
  createCustomer,
  createMaterial,
  createProduct,
  createSupplier,
  listBoms,
  listCustomers,
  listMaterials,
  listProducts,
  listSuppliers,
  listUnits,
  updateCustomer,
  updateMaterial,
  updateProduct,
  updateSupplier,
} from '../controllers/master.controller.js';
import { authenticate, authorizeRoles } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  bomSchema,
  customerSchema,
  materialSchema,
  productSchema,
  supplierSchema,
} from '../validators/master.validator.js';

const router = Router();
router.use(authenticate);

// Units
router.get('/units', listUnits);

// Products
router.get('/products', listProducts);
router.post('/products', authorizeRoles('ADMIN', 'OWNER'), validate(productSchema), createProduct);
router.put('/products/:id', authorizeRoles('ADMIN', 'OWNER'), validate(productSchema.partial()), updateProduct);

// Materials
router.get('/materials', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), listMaterials);
router.post('/materials', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(materialSchema), createMaterial);
router.put('/materials/:id', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(materialSchema.partial()), updateMaterial);

// Customers
router.get('/customers', listCustomers);
router.post('/customers', authorizeRoles('ADMIN', 'OWNER'), validate(customerSchema), createCustomer);
router.put('/customers/:id', authorizeRoles('ADMIN', 'OWNER'), validate(customerSchema.partial()), updateCustomer);

// Suppliers
router.get('/suppliers', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), listSuppliers);
router.post('/suppliers', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(supplierSchema), createSupplier);
router.put('/suppliers/:id', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(supplierSchema.partial()), updateSupplier);

// Bills of Materials
router.get('/boms', authorizeRoles('ADMIN', 'PRODUCTION', 'AUDITOR', 'OWNER'), listBoms);
router.post('/boms', authorizeRoles('ADMIN', 'PRODUCTION', 'OWNER'), validate(bomSchema), createBom);

export default router;
