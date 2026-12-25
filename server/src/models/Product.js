import mongoose from 'mongoose';

export const PRODUCT_CATEGORIES = [
  'Wires & Cables',
  'Switches & Sockets',
  'MCB & Protection',
  'Lighting',
  'Fans & Appliances',
  'Conduits & Fittings',
  'Tools & Accessories',
  'Other',
];

const productSchema = new mongoose.Schema(
  {
    sku: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 40,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    brand: {
      type: String,
      trim: true,
      default: '',
      maxlength: 80,
    },
    category: {
      type: String,
      enum: PRODUCT_CATEGORIES,
      required: true,
      default: 'Other',
    },
    unit: {
      type: String,
      trim: true,
      required: true,
      default: 'pcs',
      maxlength: 20,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    quantity: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be a whole number',
      },
    },
    minStock: {
      type: Number,
      required: true,
      min: 0,
      default: 5,
      validate: {
        validator: Number.isInteger,
        message: 'Minimum stock must be a whole number',
      },
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    collection: 'products',
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        ret.isLowStock = ret.quantity <= ret.minStock;
        ret.isOutOfStock = ret.quantity === 0;
        delete ret.__v;
        return ret;
      },
    },
  }
);

productSchema.index({ name: 'text', sku: 'text', brand: 'text' });
productSchema.index({ category: 1, isActive: 1 });

export const Product = mongoose.model('Product', productSchema);
