import { Prop, Schema } from '@nestjs/mongoose';
import {
  type ImageRights,
  ImageRightsSchema,
  type SpecResolutionStatus,
  SpecResolutionStatusSchema,
  type SpecValueType,
  SpecValueTypeSchema,
} from '@buywise/dtos';
import type {
  CatalogImageDto,
  ResolvedSpecDto,
  SpecValueDto,
} from '@buywise/dtos/catalog';
import { Types } from 'mongoose';

@Schema({ _id: false })
export class CatalogImageSubdocument {
  @Prop({ type: String, required: true })
  url!: string;

  @Prop({ type: String, required: false })
  storageKey?: string;

  @Prop({ type: Types.ObjectId, required: false })
  sourceId?: Types.ObjectId;

  @Prop({ type: Number, required: false })
  width?: number;

  @Prop({ type: Number, required: false })
  height?: number;

  @Prop({ type: Boolean, required: true })
  isPrimary!: boolean;

  @Prop({ type: String, required: false })
  alt?: string;

  @Prop({ type: String, required: true, enum: ImageRightsSchema.options })
  rights!: ImageRights;
}

@Schema({ _id: false })
export class SpecValueSubdocument {
  @Prop({ type: Number, required: false })
  valueNumber?: number;

  @Prop({ type: String, required: false })
  valueText?: string;

  @Prop({ type: Boolean, required: false })
  valueBool?: boolean;

  @Prop({ type: String, required: false })
  unit?: string;
}

@Schema({ _id: false })
export class ResolvedSpecSubdocument {
  @Prop({ type: String, required: true })
  key!: string;

  @Prop({ type: String, required: true, enum: SpecValueTypeSchema.options })
  valueType!: SpecValueType;

  @Prop({ type: Number, required: false })
  valueNumber?: number;

  @Prop({ type: String, required: false })
  valueText?: string;

  @Prop({ type: Boolean, required: false })
  valueBool?: boolean;

  @Prop({ type: Number, required: false })
  valueMin?: number;

  @Prop({ type: Number, required: false })
  valueMax?: number;

  @Prop({ type: String, required: false })
  unit?: string;

  @Prop({ type: String, required: true })
  display!: string;

  @Prop({
    type: String,
    required: true,
    enum: SpecResolutionStatusSchema.options,
  })
  status!: SpecResolutionStatus;

  @Prop({ type: SpecValueSubdocument, required: false })
  claimed?: SpecValueSubdocument;

  @Prop({ type: SpecValueSubdocument, required: false })
  measured?: SpecValueSubdocument;

  @Prop({ type: [Types.ObjectId], required: true, default: [] })
  evidenceIds!: Types.ObjectId[];

  @Prop({ type: Date, required: true })
  resolvedAt!: Date;
}

export function mapImageToDto(img: CatalogImageSubdocument): CatalogImageDto {
  return {
    url: img.url,
    ...(img.storageKey ? { storageKey: img.storageKey } : {}),
    ...(img.sourceId ? { sourceId: img.sourceId.toHexString() } : {}),
    ...(img.width !== undefined ? { width: img.width } : {}),
    ...(img.height !== undefined ? { height: img.height } : {}),
    isPrimary: img.isPrimary,
    ...(img.alt ? { alt: img.alt } : {}),
    rights: img.rights,
  };
}

export function mapSpecValueToDto(val: SpecValueSubdocument): SpecValueDto {
  return {
    ...(val.valueNumber !== undefined ? { valueNumber: val.valueNumber } : {}),
    ...(val.valueText !== undefined ? { valueText: val.valueText } : {}),
    ...(val.valueBool !== undefined ? { valueBool: val.valueBool } : {}),
    ...(val.unit ? { unit: val.unit } : {}),
  };
}

export function mapResolvedSpecToDto(
  spec: ResolvedSpecSubdocument,
): ResolvedSpecDto {
  return {
    key: spec.key,
    valueType: spec.valueType,
    ...(spec.valueNumber !== undefined
      ? { valueNumber: spec.valueNumber }
      : {}),
    ...(spec.valueText !== undefined ? { valueText: spec.valueText } : {}),
    ...(spec.valueBool !== undefined ? { valueBool: spec.valueBool } : {}),
    ...(spec.valueMin !== undefined ? { valueMin: spec.valueMin } : {}),
    ...(spec.valueMax !== undefined ? { valueMax: spec.valueMax } : {}),
    ...(spec.unit ? { unit: spec.unit } : {}),
    display: spec.display,
    status: spec.status,
    ...(spec.claimed ? { claimed: mapSpecValueToDto(spec.claimed) } : {}),
    ...(spec.measured ? { measured: mapSpecValueToDto(spec.measured) } : {}),
    evidenceIds: spec.evidenceIds.map((id) => id.toHexString()),
    resolvedAt: spec.resolvedAt.toISOString(),
  };
}

export function toImagePersistence(img: CatalogImageDto) {
  return {
    url: img.url,
    ...(img.storageKey ? { storageKey: img.storageKey } : {}),
    ...(img.sourceId ? { sourceId: new Types.ObjectId(img.sourceId) } : {}),
    ...(img.width !== undefined ? { width: img.width } : {}),
    ...(img.height !== undefined ? { height: img.height } : {}),
    isPrimary: img.isPrimary,
    ...(img.alt ? { alt: img.alt } : {}),
    rights: img.rights,
  };
}

export function toResolvedSpecPersistence(spec: ResolvedSpecDto) {
  return {
    key: spec.key,
    valueType: spec.valueType,
    ...(spec.valueNumber !== undefined
      ? { valueNumber: spec.valueNumber }
      : {}),
    ...(spec.valueText !== undefined ? { valueText: spec.valueText } : {}),
    ...(spec.valueBool !== undefined ? { valueBool: spec.valueBool } : {}),
    ...(spec.valueMin !== undefined ? { valueMin: spec.valueMin } : {}),
    ...(spec.valueMax !== undefined ? { valueMax: spec.valueMax } : {}),
    ...(spec.unit ? { unit: spec.unit } : {}),
    display: spec.display,
    status: spec.status,
    ...(spec.claimed ? { claimed: spec.claimed } : {}),
    ...(spec.measured ? { measured: spec.measured } : {}),
    evidenceIds: spec.evidenceIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id)),
    resolvedAt: new Date(spec.resolvedAt),
  };
}
