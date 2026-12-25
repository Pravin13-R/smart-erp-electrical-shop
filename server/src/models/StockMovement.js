import mongoose from 'mongoose';

export const MOVEMENT_TYPES = [
  'opening_stock',
  'sale',
  'purchase_receive',
  'adjustment_in',
  'adjustment_out',
];

const stockMovementSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    productSku: {
      type: String,
      required: true,
    },
    productName: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: MOVEMENT_TYPES,
      required: true,
      index: true,
    },
    changeQty: {
      type: Number,
      required: true,
      validate: {
        validator: Number.isInteger,
        message: 'Change quantity must be an integer',
      },
    },
    previousQty: {
      type: Number,
      required: true,
      min: 0,
    },
    newQty: {
      type: Number,
      required: true,
      min: 0,
    },
    referenceType: {
      type: String,
      enum: ['Product', 'Sale', 'PurchaseOrder', 'Manual'],
      default: 'Manual',
    },
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    note: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    collection: 'stockMovements',
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret.__v;
        return ret;
      },
    },
  }
);

stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ product: 1, createdAt: -1 });

export const StockMovement = mongoose.model('StockMovement', stockMovementSchema);
