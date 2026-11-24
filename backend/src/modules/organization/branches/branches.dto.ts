import { PartialType } from '@nestjs/swagger';
import { LocationDto } from '../location.dto.js';

export class CreateBranchDto extends LocationDto {}

export class UpdateBranchDto extends PartialType(CreateBranchDto, { skipNullProperties: false }) {}

export { EntityStatusUpdateDto as UpdateBranchStatusDto } from '../../../common/dto/action.dto.js';
