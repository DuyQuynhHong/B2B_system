import { Body, Controller, Delete, Get, Header, HttpCode, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiData, ApiErrors } from '../../common/api-response.decorators.js';
import { AuthRateLimit, CurrentPrincipal, Public } from '../../common/auth.decorators.js';
import {
  ChangePasswordDto,
  DeleteOwnAccountDto,
  ForgotPasswordDto,
  LoginDto,
  RefreshDto,
  RegisterBusinessDto,
  ResetPasswordDto,
  UpdateOwnProfileDto,
} from './auth.dto.js';
import {
  AcceptedResponse,
  AuthResponse,
  CurrentUserResponse,
  LogoutResponse,
  PasswordChangedResponse,
} from './auth.response.js';
import { AuthService } from './auth.service.js';
import type { AuthPrincipal } from './auth.types.js';
import { SessionService } from './session.service.js';

@ApiTags('Auth')
@ApiErrors()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Post('register-business')
  @Public()
  @AuthRateLimit('register')
  @ApiOperation({ summary: 'Register a store chain, manager, main location and 14-day trial' })
  @Header('Cache-Control', 'no-store')
  @ApiData(AuthResponse, { status: 201 })
  register(@Body() dto: RegisterBusinessDto) {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(200)
  @Public()
  @AuthRateLimit('login')
  @ApiOperation({ summary: 'Sign in using username and password' })
  @Header('Cache-Control', 'no-store')
  @ApiData(AuthResponse)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Post('refresh')
  @HttpCode(200)
  @Public()
  @AuthRateLimit('refresh')
  @ApiOperation({ summary: 'Rotate access and refresh tokens; old tokens stop working' })
  @Header('Cache-Control', 'no-store')
  @ApiData(AuthResponse)
  refresh(@Body() dto: RefreshDto) {
    return this.sessions.refresh(dto.refreshToken);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoke the current session' })
  @Header('Cache-Control', 'no-store')
  @ApiData(LogoutResponse)
  logout(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.logout(principal);
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'Get the current user and effective permissions' })
  @Header('Cache-Control', 'no-store')
  @ApiData(CurrentUserResponse)
  me(@CurrentPrincipal() principal: AuthPrincipal) {
    return this.auth.me(principal);
  }

  @ApiBearerAuth()
  @Patch('me')
  @ApiOperation({ summary: 'Update the authenticated user profile' })
  @ApiData(CurrentUserResponse)
  updateMe(@CurrentPrincipal() principal: AuthPrincipal, @Body() dto: UpdateOwnProfileDto) {
    return this.auth.updateMe(principal, dto);
  }

  @ApiBearerAuth()
  @Delete('me')
  @AuthRateLimit('change')
  @ApiOperation({ summary: 'Deactivate the authenticated account and revoke all sessions' })
  @Header('Cache-Control', 'no-store')
  @ApiData(LogoutResponse)
  deleteMe(@CurrentPrincipal() principal: AuthPrincipal, @Body() dto: DeleteOwnAccountDto) {
    return this.auth.deleteMe(principal, dto);
  }

  @ApiBearerAuth()
  @Post('change-password')
  @AuthRateLimit('change')
  @HttpCode(200)
  @ApiOperation({ summary: 'Change password and revoke all sessions' })
  @Header('Cache-Control', 'no-store')
  @ApiData(PasswordChangedResponse)
  changePassword(@CurrentPrincipal() principal: AuthPrincipal, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(principal, dto);
  }

  @Post('forgot-password')
  @HttpCode(202)
  @Public()
  @AuthRateLimit('forgot')
  @ApiOperation({ summary: 'Request password reset; identical response for unknown accounts' })
  @Header('Cache-Control', 'no-store')
  @ApiData(AcceptedResponse, { status: 202 })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Post('reset-password')
  @HttpCode(200)
  @Public()
  @AuthRateLimit('reset')
  @ApiOperation({ summary: 'Consume a reset token once and revoke all sessions' })
  @Header('Cache-Control', 'no-store')
  @ApiData(PasswordChangedResponse)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }
}
