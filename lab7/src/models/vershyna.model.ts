import { Types, HydratedDocument, Model, Schema, model } from 'mongoose';
import { MASYVY, DIFFICULTIES } from '../schemas/vershyna.schema';

export const TWO_THOUSAND_METERS = 2000;

export interface IVershyna {
  ownerId: Types.ObjectId;
  nazva: string;
  opys?: string;
  vysota: number;
  masyv: (typeof MASYVY)[number];
  skladnist: (typeof DIFFICULTIES)[number];
  createdAt: Date;
  updatedAt: Date;
}

export interface VershynaVirtuals {
  chyDvotysiachnyk: boolean;
}

type VershynaModelType = Model<IVershyna, {}, {}, VershynaVirtuals>;

export type VershynaDoc = HydratedDocument<IVershyna, VershynaVirtuals>;

export const startsWithUppercase = (nazva: string): boolean => /^\p{Lu}/u.test(nazva);

const vershynaSchema = new Schema<IVershyna, VershynaModelType, {}, {}, VershynaVirtuals>(
  {
    ownerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    nazva: {
      type: String,
      required: [true, 'Назва вершини обовʼязкова'],
      trim: true,
      unique: true,
      minlength: [1, 'Мінімум 1 символ'],
      maxlength: [100, 'Максимум 100 символів'],
      validate: {
        validator: startsWithUppercase,
        message: (props: { value: string }) => `Назва «${props.value}» має починатися з великої літери`,
      },
    },
    opys: {
      type: String,
      trim: true,
      maxlength: [500, 'Максимум 500 символів'],
    },
    vysota: {
      type: Number,
      required: [true, 'Висота обовʼязкова'],
      min: [100, 'Висота не може бути меншою за {MIN} м'],
      max: [8849, 'Висота не може перевищувати {MAX} м'],
      validate: {
        validator: Number.isInteger,
        message: 'Висота має бути цілим числом метрів',
      },
    },
    masyv: {
      type: String,
      required: [true, 'Масив обовʼязковий'],
      enum: { values: MASYVY, message: 'Невідомий масив «{VALUE}»' },
    },
    skladnist: {
      type: String,
      enum: { values: DIFFICULTIES, message: 'Невідома складність «{VALUE}»' },
      default: 'serednia',
    },
  },
  {
    collection: 'vershyny',
    timestamps: true,
    toJSON: {
      virtuals: true,
      versionKey: false,
      transform: (_doc, ret) => {
        Reflect.deleteProperty(ret, '_id');
        return ret;
      },
    },
  },
);

vershynaSchema.virtual('chyDvotysiachnyk').get(function (this: IVershyna): boolean {
  return this.vysota >= TWO_THOUSAND_METERS;
});

export const VershynaModel = model<IVershyna, VershynaModelType>('Vershyna', vershynaSchema);
