import { IsIn, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ScanDto {
  @IsIn(['image/jpeg', 'image/png', 'image/webp'], { message: 'Photo must be a JPEG, PNG or WebP image' })
  mediaType: 'image/jpeg' | 'image/png' | 'image/webp';

  /** Base64 of the photo WITHOUT the "data:image/...;base64," prefix. */
  @IsString() @MinLength(100, { message: 'The photo is empty' }) @MaxLength(7_000_000, { message: 'The photo is too large' })
  @Matches(/^[A-Za-z0-9+/=]+$/, { message: 'The photo data is not valid base64' })
  imageBase64: string;
}
