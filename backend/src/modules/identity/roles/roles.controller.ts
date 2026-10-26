import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/auth.decorators.js';
import { AuthGuard } from '../../../common/auth.guard.js';
import { RolesGuard } from '../common/roles.guard.js';
import { RolesService } from './roles.service.js';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
@UseGuards(AuthGuard, RolesGuard)
@Roles('ADMIN')
export class RolesController {
  constructor(private readonly roles: RolesService) { }

  @Get()
  @ApiOperation({ summary: 'Danh sách vai trò' })
  findAll() {
    return this.roles.findAll();
  }
}
