import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsUUID,
  Min,
} from 'class-validator';

export class EnrollDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  courseId!: string;
}

export class UpdateProgressDto {
  @ApiProperty({ minimum: 0, description: 'Vị trí phát hiện tại, tính bằng giây' })
  @IsInt()
  @Min(0)
  positionSec!: number;

  @ApiPropertyOptional({ minimum: 0, description: 'Số giây học mới từ lần cập nhật trước' })
  @IsOptional()
  @IsInt()
  @Min(0)
  watchedSeconds?: number;

  @ApiPropertyOptional({ minimum: 1, description: 'Thời lượng video, tính bằng giây' })
  @IsOptional()
  @IsInt()
  @Min(1)
  durationSec?: number;
}

export class SubmitQuizDto {
  @ApiProperty({ type: [Number], minItems: 1, maxItems: 50 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsInt({ each: true })
  @Min(0, { each: true })
  answers!: number[];
}