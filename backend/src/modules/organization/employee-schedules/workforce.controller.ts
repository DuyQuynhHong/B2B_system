import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ApiErrors } from '../../../common/api-response.decorators.js';
import { CurrentPrincipal } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { ShiftTemplatesService } from './shift-templates.service.js';
import {
  AssignReplacementDto,
  CreateWorkRequestDto,
  LocationWeekDto,
  MonthlyReportDto,
  PublishPlanDto,
  RegisterAvailabilityDto,
  ReviewWorkRequestDto,
  SavePlanDto,
  SaveShiftTemplateDto,
  ShiftTemplateScopeDto,
  WeekDto,
} from './workforce.dto.js';
import { WorkforceRequestsService } from './workforce-requests.service.js';
import { WorkforceService } from './workforce.service.js';

@ApiTags('Staff Workforce')
@ApiBearerAuth()
@ApiErrors()
@Controller('staff-workforce')
export class WorkforceController {
  constructor(
    private readonly service: WorkforceService,
    private readonly requests: WorkforceRequestsService,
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

  @Get('me')
  ownWeek(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: WeekDto) {
    return this.service.ownWeek(principal, query);
  }

  @Get('monthly')
  monthly(@CurrentPrincipal() principal: AuthPrincipal, @Query() query: MonthlyReportDto) {
    return this.service.monthly(principal, query);
  }

  @Put('plan')
  savePlan(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: SavePlanDto) {
    return this.service.savePlan(principal, body);
  }

  @Post('plan/publish')
  publishPlan(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: PublishPlanDto) {
    return this.service.publishPlan(principal, body);
  }

  @Post('requests')
  create(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: CreateWorkRequestDto) {
    return this.requests.create(principal, body);
  }

  @Post('availability')
  registerAvailability(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: RegisterAvailabilityDto,
  ) {
    return this.requests.registerAvailability(principal, body);
  }

  @Delete('requests/:id')
  withdraw(@CurrentPrincipal() principal: AuthPrincipal, @Param('id', ParseUUIDPipe) id: string) {
    return this.requests.withdraw(principal, id);
  }

  @Patch('requests/:id/review')
  review(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReviewWorkRequestDto,
  ) {
    return this.requests.review(principal, id, body);
  }

  @Patch('requests/:id/replacement')
  replace(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AssignReplacementDto,
  ) {
    return this.requests.assignReplacement(principal, id, body);
  }
}
