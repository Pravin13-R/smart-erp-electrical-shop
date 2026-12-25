import { connectDB, disconnectDB } from './config/db.js';
import { User } from './models/User.js';
import { Product } from './models/Product.js';
import { StockMovement } from './models/StockMovement.js';
import { Supplier } from './models/Supplier.js';
import { PurchaseOrder } from './models/PurchaseOrder.js';
import { Sale } from './models/Sale.js';

const DEMO_USERS = [
  {
    name: 'Pravin',
    email: 'admin@smarterp.local',
    password: 'AdminPassword@123',
    role: 'admin',
  },
  {
    name: 'Mounesh',
    email: 'manager@smarterp.local',
    password: 'ManagerPassword@123',
    role: 'manager',
  },
  {
    name: 'Thirukumaran',
    email: 'staff@smarterp.local',
    password: 'StaffPassword@123',
    role: 'staff',
  },
];

const SAMPLE_PRODUCTS = [
  {
    sku: 'EL-WIR-15',
    name: 'FR PVC Copper Wire 1.5 sq mm (90m Coil)',
    brand: 'Polycab',
    category: 'Wires & Cables',
    unit: 'coil',
    price: 1650,
    quantity: 28,
    minStock: 10,
    description: 'Flame-retardant multi-strand copper wire for lighting circuits.',
  },
  {
    sku: 'EL-WIR-25',
    name: 'FR PVC Copper Wire 2.5 sq mm (90m Coil)',
    brand: 'Havells',
    category: 'Wires & Cables',
    unit: 'coil',
    price: 2590,
    quantity: 6,
    minStock: 10,
    description: 'Heavy-duty copper wire for power sockets and AC points.',
  },
  {
    sku: 'EL-MCB-16A',
    name: 'Single Pole MCB 16A C-Curve',
    brand: 'Schneider',
    category: 'MCB & Protection',
    unit: 'pcs',
    price: 245,
    quantity: 45,
    minStock: 15,
    description: 'Miniature circuit breaker for overload and short-circuit protection.',
  },
  {
    sku: 'EL-MCB-32A',
    name: 'Double Pole MCB 32A C-Curve',
    brand: 'Legrand',
    category: 'MCB & Protection',
    unit: 'pcs',
    price: 690,
    quantity: 4,
    minStock: 8,
    description: 'Main incomer DP breaker for domestic distribution boards.',
  },
  {
    sku: 'EL-SWT-6A',
    name: 'Modular 1-Way Switch 6A White',
    brand: 'Anchor Roma',
    category: 'Switches & Sockets',
    unit: 'pcs',
    price: 42,
    quantity: 180,
    minStock: 40,
    description: 'Flush-mount modular switch, polycarbonate matte finish.',
  },
  {
    sku: 'EL-SCK-16A',
    name: 'Modular 3-Pin Power Socket 16A',
    brand: 'Anchor Roma',
    category: 'Switches & Sockets',
    unit: 'pcs',
    price: 165,
    quantity: 9,
    minStock: 12,
    description: 'Shuttered universal socket for geysers and heavy appliances.',
  },
  {
    sku: 'EL-LED-9W',
    name: 'LED Bulb 9W Cool Daylight B22',
    brand: 'Philips',
    category: 'Lighting',
    unit: 'pcs',
    price: 110,
    quantity: 95,
    minStock: 25,
    description: 'Energy-efficient 9W LED lamp, 900 lumens, 2-year warranty.',
  },
  {
    sku: 'EL-LED-20W',
    name: 'LED Batten Tube Light 20W 4ft',
    brand: 'Crompton',
    category: 'Lighting',
    unit: 'pcs',
    price: 280,
    quantity: 3,
    minStock: 10,
    description: 'Slim polycarbonate LED batten with surge protection.',
  },
  {
    sku: 'EL-FAN-1200',
    name: 'Ceiling Fan 1200mm High Speed Brown',
    brand: 'Usha',
    category: 'Fans & Appliances',
    unit: 'pcs',
    price: 2450,
    quantity: 14,
    minStock: 5,
    description: 'Copper winding 3-blade ceiling fan, 380 RPM.',
  },
  {
    sku: 'EL-CND-20',
    name: 'Rigid PVC Conduit Pipe 20mm (3m)',
    brand: 'Precision',
    category: 'Conduits & Fittings',
    unit: 'length',
    price: 95,
    quantity: 60,
    minStock: 20,
    description: 'Medium-grade electrical wiring conduit pipe.',
  },
  {
    sku: 'EL-EXT-4W',
    name: '4-Socket Spike Guard Extension 2m',
    brand: 'GM Modular',
    category: 'Tools & Accessories',
    unit: 'pcs',
    price: 520,
    quantity: 0,
    minStock: 6,
    description: 'Surge-protected extension board with individual switches.',
  },
  {
    sku: 'EL-TAP-PVC',
    name: 'PVC Insulation Tape 18mm (Pack of 10)',
    brand: 'Steelgrip',
    category: 'Tools & Accessories',
    unit: 'pack',
    price: 140,
    quantity: 34,
    minStock: 10,
    description: 'Flame-retardant self-adhesive electrical tape.',
  },
];

const SAMPLE_SUPPLIERS = [
  {
    name: 'VoltLine Cables & Wires Co.',
    contactPerson: 'Suresh Menon',
    phone: '+91 98200 11223',
    email: 'orders@voltlinecables.example',
    address: 'Plot 14, Industrial Estate, Phase 2',
    gstNumber: '27AABCV1234F1Z5',
  },
  {
    name: 'BrightSpark Lighting Distributors',
    contactPerson: 'Priya Verma',
    phone: '+91 98111 44556',
    email: 'sales@brightspark.example',
    address: '42 Market Yard, Electrical Lane',
    gstNumber: '27BBCDB5678G1Z2',
  },
  {
    name: 'PrimeSwitch & Protection Hub',
    contactPerson: 'Karan Desai',
    phone: '+91 98333 77889',
    email: 'dispatch@primeswitch.example',
    address: 'Shop 8, Metro Trade Complex',
    gstNumber: '27CCDPS9012H1Z9',
  },
];

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

function daysAgoDate(days, hour = 11) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, 15, 0, 0);
  return d;
}

async function seed() {
  await connectDB();
  console.log('Seeding Smart ERP database...');

  // 1. Users
  const userMap = {};
  for (const demo of DEMO_USERS) {
    const passwordHash = await User.hashPassword(demo.password);
    let user = await User.findOne({ email: demo.email });
    if (user) {
      user.name = demo.name;
      user.role = demo.role;
      user.isActive = true;
      user.passwordHash = passwordHash;
      await user.save();
    } else {
      user = await User.create({
        name: demo.name,
        email: demo.email,
        passwordHash,
        role: demo.role,
        isActive: true,
      });
    }
    userMap[demo.role] = user;
  }
  console.log('  Seeded 3 demo users.');

  // 2. Products + opening stock movements
  const productMap = {};
  let createdProducts = 0;
  for (const item of SAMPLE_PRODUCTS) {
    let product = await Product.findOne({ sku: item.sku });
    if (!product) {
      product = await Product.create({
        ...item,
        createdBy: userMap.admin._id,
        updatedBy: userMap.admin._id,
      });
      createdProducts += 1;
      if (product.quantity > 0) {
        await StockMovement.create({
          product: product._id,
          productSku: product.sku,
          productName: product.name,
          type: 'opening_stock',
          changeQty: product.quantity,
          previousQty: 0,
          newQty: product.quantity,
          referenceType: 'Product',
          referenceId: product._id,
          note: 'Initial seeded stock',
          performedBy: userMap.admin._id,
        });
      }
    }
    productMap[item.sku] = product;
  }
  console.log(`  Seeded ${createdProducts} new products (${SAMPLE_PRODUCTS.length - createdProducts} existing).`);

  // 3. Suppliers
  const supplierList = [];
  let createdSuppliers = 0;
  for (const s of SAMPLE_SUPPLIERS) {
    let sup = await Supplier.findOne({ name: s.name });
    if (!sup) {
      sup = await Supplier.create(s);
      createdSuppliers += 1;
    }
    supplierList.push(sup);
  }
  console.log(`  Seeded ${createdSuppliers} new suppliers (${SAMPLE_SUPPLIERS.length - createdSuppliers} existing).`);

  // 4. Sample Purchase Orders (pending, approved, received)
  const samplePOs = [
    {
      poNumber: 'PO-SEED-0001',
      supplier: supplierList[0]._id,
      status: 'pending',
      items: [
        { sku: 'EL-WIR-25', quantity: 15, unitCost: 2050 },
        { sku: 'EL-EXT-4W', quantity: 12, unitCost: 390 },
      ],
      notes: 'Restock urgent low-stock cables and spike guards',
    },
    {
      poNumber: 'PO-SEED-0002',
      supplier: supplierList[1]._id,
      status: 'approved',
      items: [{ sku: 'EL-LED-20W', quantity: 20, unitCost: 210 }],
      notes: 'Approved awaiting courier delivery',
    },
    {
      poNumber: 'PO-SEED-0003',
      supplier: supplierList[2]._id,
      status: 'received',
      items: [
        { sku: 'EL-MCB-16A', quantity: 20, unitCost: 185 },
        { sku: 'EL-SWT-6A', quantity: 60, unitCost: 30 },
      ],
      notes: 'Delivered and stocked prior to launch',
    },
  ];

  let createdPOs = 0;
  for (const poDef of samplePOs) {
    if (await PurchaseOrder.findOne({ poNumber: poDef.poNumber })) continue;
    const items = poDef.items.map((l) => {
      const p = productMap[l.sku];
      return {
        product: p._id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        quantity: l.quantity,
        unitCost: l.unitCost,
        lineTotal: round2(l.quantity * l.unitCost),
      };
    });
    const totalAmount = round2(items.reduce((sum, i) => sum + i.lineTotal, 0));
    await PurchaseOrder.create({
      poNumber: poDef.poNumber,
      supplier: poDef.supplier,
      items,
      totalAmount,
      status: poDef.status,
      notes: poDef.notes,
      expectedDate: daysAgoDate(-3),
      createdBy: userMap.manager._id,
      approvedBy: poDef.status !== 'pending' ? userMap.manager._id : null,
      approvedAt: poDef.status !== 'pending' ? daysAgoDate(1) : null,
      receivedBy: poDef.status === 'received' ? userMap.admin._id : null,
      receivedAt: poDef.status === 'received' ? daysAgoDate(2) : null,
    });
    createdPOs += 1;
  }
  console.log(`  Seeded ${createdPOs} new purchase orders.`);

  // 5. Sample historical sales (for dashboard charts & best/slow sellers)
  const sampleSales = [
    {
      invoiceNumber: 'INV-SEED-0001',
      customerName: 'Apex Interiors',
      customerPhone: '9876543210',
      paymentMethod: 'upi',
      taxRate: 18,
      discountAmount: 100,
      daysAgo: 0,
      items: [
        { sku: 'EL-WIR-15', quantity: 2 },
        { sku: 'EL-LED-9W', quantity: 10 },
      ],
    },
    {
      invoiceNumber: 'INV-SEED-0002',
      customerName: 'Walk-in Customer',
      customerPhone: '',
      paymentMethod: 'cash',
      taxRate: 18,
      discountAmount: 0,
      daysAgo: 1,
      items: [
        { sku: 'EL-SWT-6A', quantity: 24 },
        { sku: 'EL-MCB-16A', quantity: 6 },
      ],
    },
    {
      invoiceNumber: 'INV-SEED-0003',
      customerName: 'R.K. Builders',
      customerPhone: '9822001144',
      paymentMethod: 'bank_transfer',
      taxRate: 18,
      discountAmount: 250,
      daysAgo: 3,
      items: [
        { sku: 'EL-FAN-1200', quantity: 3 },
        { sku: 'EL-WIR-25', quantity: 2 },
      ],
    },
    {
      invoiceNumber: 'INV-SEED-0004',
      customerName: 'Shree Electric Works',
      customerPhone: '9812345678',
      paymentMethod: 'card',
      taxRate: 12,
      discountAmount: 0,
      daysAgo: 5,
      items: [
        { sku: 'EL-LED-9W', quantity: 15 },
        { sku: 'EL-TAP-PVC', quantity: 8 },
      ],
    },
    {
      invoiceNumber: 'INV-SEED-0005',
      customerName: 'Metro Maintenance',
      customerPhone: '9800112233',
      paymentMethod: 'upi',
      taxRate: 18,
      discountAmount: 150,
      daysAgo: 9,
      items: [
        { sku: 'EL-CND-20', quantity: 20 },
        { sku: 'EL-SWT-6A', quantity: 30 },
      ],
    },
  ];

  let createdSales = 0;
  for (const sDef of sampleSales) {
    if (await Sale.findOne({ invoiceNumber: sDef.invoiceNumber })) continue;
    const items = sDef.items.map((l) => {
      const p = productMap[l.sku];
      return {
        product: p._id,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        unitPrice: p.price,
        quantity: l.quantity,
        lineTotal: round2(p.price * l.quantity),
      };
    });
    const subtotal = round2(items.reduce((sum, i) => sum + i.lineTotal, 0));
    const taxable = round2(subtotal - sDef.discountAmount);
    const taxAmount = round2((taxable * sDef.taxRate) / 100);
    const grandTotal = round2(taxable + taxAmount);
    const saleDate = daysAgoDate(sDef.daysAgo, 13);

    await Sale.collection.insertOne({
      invoiceNumber: sDef.invoiceNumber,
      customerName: sDef.customerName,
      customerPhone: sDef.customerPhone,
      items,
      subtotal,
      discountAmount: sDef.discountAmount,
      taxRate: sDef.taxRate,
      taxAmount,
      grandTotal,
      paymentMethod: sDef.paymentMethod,
      notes: 'Sample seeded invoice for dashboard reporting',
      createdBy: userMap.staff._id,
      createdAt: saleDate,
      updatedAt: saleDate,
    });
    createdSales += 1;
  }
  console.log(`  Seeded ${createdSales} new sample sales invoices.`);

  console.log('\nDemo login credentials:');
  console.log('  Admin:   admin@smarterp.local   / AdminPassword@123');
  console.log('  Manager: manager@smarterp.local / ManagerPassword@123');
  console.log('  Staff:   staff@smarterp.local   / StaffPassword@123');

  await disconnectDB();
}

seed().catch(async (err) => {
  console.error('Seed failed:', err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
