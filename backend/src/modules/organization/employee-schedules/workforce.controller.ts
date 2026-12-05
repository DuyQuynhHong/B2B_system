import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { ShiftTemplatesService } from './shift-templates.service.js';
import {
  AssignWeeklyShiftsDto,
  LocationWeekDto,
  MonthlyReportDto,
  SaveShiftTemplateDto,
  ShiftTemplateScopeDto,
} from './workforce.dto.js';
import { WorkforceService } from './workforce.service.js';

@ApiTags('Staff Workforce')
@ApiBearerAuth()
@ApiErrors()
@Controller('staff-workforce')
export class WorkforceController {
  constructor(
    private readonly service: WorkforceService,
    private readonly templates: ShiftTemplatesService,
  ) {}

  @Get('locations')
  locations(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.service.locations(principal);
  }

  @Get('shift-templates')
  listTemplates(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Query() query: ShiftTemplateScopeDto,
  ) {
    return this.templates.list(principal, query);
  }

  @Post('shift-templates')
  createTemplate(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: SaveShiftTemplateDto) {
    return this.templates.save(principal, body);
  }

  @Patch('shift-templates/:id')
  updateTemplate(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SaveShiftTemplateDto,
  ) {
    return this.templates.save(principal, body, id);
  }

  @Delete('shift-templates/:id')
  removeTemplate(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ShiftTemplateScopeDto,
  ) {
    return this.templates.remove(principal, query, id);
  }

  @Get('week')
  week(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: LocationWeekDto) {
    return this.service.week(principal, query);
  }

  @Get('monthly')
  monthly(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: MonthlyReportDto) {
    return this.service.monthly(principal, query);
  }

  @Post('assignments')
  assign(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: AssignWeeklyShiftsDto) {
    return this.service.assign(principal, body);
  }
}
