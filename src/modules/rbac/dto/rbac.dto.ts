import {
  IsArray,
  IsBoolean,
  IsIn,
  IsMongoId,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreatePermissionDto {
  @IsString()
  @Matches(/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)+$/, {
    message: 'code must contain dot-separated lower-case parts',
  })
  code!: string;
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;
  @IsString()
  @MaxLength(1000)
  description!: string;
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdatePermissionDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CreateGroupDto {
  @IsString()
  @Matches(/^[a-z][a-z0-9_-]*$/)
  code!: string;
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  permissionIds?: string[];
  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  parentGroupIds?: string[];
}

export class UpdateGroupDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name?: string;
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ReplaceIdsDto {
  @IsArray()
  @IsMongoId({ each: true })
  ids!: string[];
}

export class ReplaceUserGroupsDto {
  @IsArray()
  @IsMongoId({ each: true })
  groupIds!: string[];
}

export class OverridePermissionDto {
  @IsIn(['allow', 'deny'])
  effect!: 'allow' | 'deny';
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}
