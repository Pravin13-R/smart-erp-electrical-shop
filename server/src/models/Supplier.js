import mongoose from 'mongoose';

const supplierSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    contactPerson: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    phone: {
      type: String,
      trim: true,
      required: true,
      maxlength: 30,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
      maxlength: 140,
    },
    address: {
      type: String,
      trim: true,
      default: '',
      maxlength: 300,
    },
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
      maxlength: 30,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 400,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    collection: 'suppliers',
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

supplierSchema.index({ name: 1 });

export const Supplier = mongoose.model('Supplier', supplierSchema);
