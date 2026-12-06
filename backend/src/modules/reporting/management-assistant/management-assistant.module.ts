import { Body, Controller, Get, HttpCode, Module, Post, Put } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsIn,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { CurrentPrincipal } from '../../../common/auth.decorators.js';
import type { AuthPrincipal } from '../../identity/auth.types.js';
import { RetailSharedModule } from '../../retail/retail-shared.module.js';
import { DashboardModule } from '../dashboard/dashboard.module.js';
import { ReportsModule } from '../reports/reports.module.js';
import {
  attentionKinds,
  ManagementAttention,
  type AttentionKind,
} from './management-attention.service.js';
import { ManagementAssistant } from './management-assistant.service.js';
import { ManagementExplanation } from './management-explanation.service.js';
import { ManagementDigestService } from './management-digest.service.js';
import { ManagementInsights } from './management-insights.service.js';

class AttentionContextDto {
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  asOf!: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsIn(['branches', 'warehouses'])
  locationKind?: 'branches' | 'warehouses';

  @IsOptional()
  @IsIn(attentionKinds)
  kind?: AttentionKind;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(1_000_000)
  page?: number;
}

class AttentionComparisonDto {
  @Matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  asOf!: string;

  @IsOptional()
  @IsUUID()
  deliveryLeadBranchId?: string | null;

  @IsOptional()
  @IsUUID()
  stockLeadBranchId?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  branchIds?: string[];

  @IsOptional()
  @IsIn(attentionKinds)
  selectionKind?: AttentionKind;
}

class ManagementQuestionDto {
  @IsString()
  @Length(1, 500)
  question!: string;

  @IsOptional()
  @IsUUID()
  locationId?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AttentionContextDto)
  attention?: AttentionContextDto;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => AttentionComparisonDto)
  attentionComparison?: AttentionComparisonDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  recentAttentionBranchIds?: string[];
}

class ManagementDigestDto {
  @IsBoolean()
  enabled!: boolean;
}

@Controller('management-assistant')
class ManagementAssistantController {
  constructor(
    private readonly assistant: ManagementAssistant,
    private readonly explanation: ManagementExplanation,
    private readonly digest: ManagementDigestService,
  ) {}

  @Get('daily-report')
  preference(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.digest.preference(principal);
  }

  @Put('daily-report')
  async savePreference(
    @CurrentPrincipal() principal: AuthPrincipal,
    @Body() body: ManagementDigestDto,
  ) {
    return this.digest.save(principal, body.enabled);
  }

  @Post('questions')
  @HttpCode(200)
  async ask(@CurrentPrincipal() principal: AuthPrincipal, @Body() body: ManagementQuestionDto) {
    const result = await this.assistant.ask(
      principal,
      body.question.trim(),
      body.locationId,
      body.attention,
      body.recentAttentionBranchIds,
      body.attentionComparison,
    );

    if (!('grounding' in result)) {
      return result;
    }

    const { grounding, ...answer } = result;
    const explanation = await this.explanation.explain(grounding);

    return explanation ? { ...answer, explanation } : answer;
  }
}

@Module({
  imports: [RetailSharedModule, DashboardModule, ReportsModule],
  controllers: [ManagementAssistantController],
  providers: [
    ManagementAssistant,
    ManagementAttention,
    ManagementExplanation,
    ManagementInsights,
    ManagementDigestService,
  ],
})
export class ManagementAssistantModule {}
