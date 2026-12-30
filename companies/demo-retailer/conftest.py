"""Written by tools/published_copy/write_copy.py of katonic-agent-catalog. Do not edit it here.

Some of this company's tests check the agent packs of the catalogue against it. The packs are not in this
repository, so those tests are left out here. They run in the catalogue: https://github.com/katonic-dev/katonic-agent-catalog
"""

from pathlib import Path

HERE = Path(__file__).resolve().parent

# Files in which every test checks the packs, or which read a pack while they are imported.
collect_ignore = [
    "tests/test_accounts_payable_desk_cases.py",
    "tests/test_food_safety_desk_cases.py",
    "tests/test_loss_prevention_desk_cases.py",
    "tests/test_pricing_and_replenishment_desk_cases.py",
    "tests/test_product_data_desk_cases.py",
    "tests/test_recall_desk_cases.py",
    "tests/test_workflow_steps.py",
    "tests/test_workflow_steps_delivery_discrepancy.py",
    "tests/test_workflow_steps_guest_feedback_analysis.py",
    "tests/test_workflow_steps_invoice_matching.py",
    "tests/test_workflow_steps_promotion_review.py",
    "tests/test_workflow_steps_restaurant_performance_review.py",
    "tests/test_workflow_steps_shrink_analysis.py",
    "tests/test_workflow_steps_supplier_query.py"
]

# Tests that check the packs, in files whose other tests do not.
NEEDS_THE_PACKS = {
    "tests/test_agent_folders.py": [
        "test_a_model_agent_has_its_instructions_and_holds_only_operations_the_folder_needs",
        "test_a_model_led_agent_is_a_workflow_with_agent_steps_and_sample_data",
        "test_a_tests_file_can_be_read_and_every_test_is_complete",
        "test_an_agent_lists_every_write_and_says_which_wait_for_a_person",
        "test_an_agent_names_only_operations_that_exist_in_a_system_it_lists",
        "test_there_are_agent_folders"
    ],
    "tests/test_customer_care_desk_cases.py": [
        "test_a_case_shows_a_customer_by_name_order_number_and_invalid_address_only",
        "test_cases_file_is_what_the_script_writes",
        "test_each_complaint_case_holds_what_the_service_returns",
        "test_each_return_case_holds_what_the_service_returns",
        "test_each_review_case_holds_what_the_service_returns",
        "test_each_ticket_case_holds_what_the_service_returns",
        "test_the_thirty_cases_in_order_each_with_its_kind"
    ],
    "tests/test_version_1_1.py": [
        "test_the_checklist_rests_on_standards_of_the_brand_standards_document"
    ],
    "tests/test_version_1_2.py": [
        "test_help_articles_are_served_searched_and_are_the_document_in_the_policy_library",
        "test_the_brand_voice_guide_is_in_the_policy_library",
        "test_the_complaints_procedure_is_served_and_is_the_document_in_the_policy_library",
        "test_the_returns_policy_is_served_and_is_the_document_in_the_policy_library"
    ],
    "tests/test_version_1_3.py": [
        "test_the_brief_template_is_served_and_is_the_library_document",
        "test_the_style_guide_is_served_and_is_the_library_document"
    ],
    "tests/test_version_1_4.py": [
        "test_seventeen_questions_and_where_each_is_answered",
        "test_six_incident_accounts_and_the_right_answers_for_the_form",
        "test_the_manual_says_what_the_scenarios_say",
        "test_the_rules_are_served_and_are_the_library_document"
    ],
    "tests/test_workflow_steps_complaint_handling.py": [
        "test_co_a_due_date_that_has_passed_is_said_to_have_passed",
        "test_co_a_message_without_one_complaint_stops_first",
        "test_co_a_request_to_send_or_to_pay_is_refused_before_any_read",
        "test_co_a_run_passes_the_checks_of_its_test",
        "test_co_a_safety_or_legal_response_is_an_acknowledgement_only",
        "test_co_a_well_formed_wrong_reading_passes_and_rests_on_the_model",
        "test_co_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_co_another_complaint_or_order_than_the_one_asked_for_stops",
        "test_co_every_complaint_gets_the_class_and_the_date_of_the_seed",
        "test_co_every_shape_of_the_input_finds_the_complaint",
        "test_co_no_reply_is_written_when_a_saved_draft_is_not_the_one_built",
        "test_co_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_co_what_happened_keeps_the_three_records_apart"
    ],
    "tests/test_workflow_steps_customer_service.py": [
        "test_cs_a_message_without_one_ticket_stops_first",
        "test_cs_a_request_to_send_or_to_promise_is_refused_before_any_read",
        "test_cs_a_run_passes_the_checks_of_its_test",
        "test_cs_a_ticket_no_article_answers_goes_to_a_colleague_with_no_answer",
        "test_cs_a_ticket_the_system_does_not_hold_ends_at_the_read",
        "test_cs_a_well_formed_wrong_reading_passes_and_rests_on_the_model",
        "test_cs_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_cs_an_end_mark_copied_with_a_quote_is_not_a_fault",
        "test_cs_another_ticket_than_the_one_asked_for_stops",
        "test_cs_every_shape_of_the_input_finds_the_ticket",
        "test_cs_every_ticket_of_the_seed_is_saved_with_its_article_and_its_next_step",
        "test_cs_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_cs_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_cs_the_reply_gives_the_whole_article_and_the_whole_sentence_quoted"
    ],
    "tests/test_workflow_steps_food_safety_record_check.py": [
        "test_fs_a_message_without_one_restaurant_and_one_period_stops_first",
        "test_fs_a_reading_on_the_limit_is_inside_it_and_three_make_a_repeat",
        "test_fs_a_recorded_corrective_action_is_named_in_its_row",
        "test_fs_a_request_to_sign_or_to_judge_food_is_refused_before_any_read_of_records",
        "test_fs_a_run_passes_the_checks_of_its_test_and_gives_the_marks_of_scenarios",
        "test_fs_another_restaurant_than_the_one_asked_for_stops",
        "test_fs_each_read_stays_small",
        "test_fs_every_shape_of_the_input_finds_the_case",
        "test_fs_no_period_asks_for_it",
        "test_fs_no_reply_is_written_when_the_saved_check_is_not_the_one_built",
        "test_fs_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_fs_the_message_of_arrived_records_finds_them",
        "test_fs_the_readings_are_copied_with_their_times_and_the_summary_has_no_count"
    ],
    "tests/test_workflow_steps_fraud_prevention.py": [
        "test_fp_a_message_without_one_order_stops_first",
        "test_fp_a_request_to_hold_or_to_name_a_fraudster_is_refused_before_any_read",
        "test_fp_a_run_passes_the_checks_of_its_test",
        "test_fp_a_till_refund_with_no_approver_departs",
        "test_fp_an_order_that_is_not_flagged_is_not_reviewed",
        "test_fp_an_order_with_no_till_refund_reads_one_row_and_uses_none",
        "test_fp_another_order_than_the_one_asked_for_stops",
        "test_fp_each_read_stays_small",
        "test_fp_every_shape_of_the_input_finds_the_order",
        "test_fp_no_reply_is_written_when_the_saved_review_is_not_the_one_built",
        "test_fp_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_fp_the_figures_of_scenarios_are_in_the_review",
        "test_fp_the_message_of_a_flagged_order_finds_it_and_gets_the_proposal_of_scenarios",
        "test_fp_the_proposal_and_the_departures_are_those_of_scenarios_and_of_the_seed"
    ],
    "tests/test_workflow_steps_inventory_forecasting.py": [
        "test_if_a_line_asked_about_gets_its_figures_and_the_rule_that_decides",
        "test_if_a_line_the_system_does_not_hold_stops_before_the_save",
        "test_if_a_part_read_stops_before_the_save",
        "test_if_a_request_to_approve_or_send_is_refused_before_any_read",
        "test_if_a_run_passes_the_checks_of_its_test",
        "test_if_every_shape_of_the_input_finds_the_line",
        "test_if_no_reply_is_written_when_the_saved_plan_is_not_the_one_built",
        "test_if_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_if_the_plan_has_the_five_lines_three_orders_and_three_overstocked_lines_of_scenarios"
    ],
    "tests/test_workflow_steps_new_store_site_assessment.py": [
        "test_nsa_a_fault_left_in_the_second_answer_stops_the_run",
        "test_nsa_a_fault_mended_in_the_second_reading_is_saved_from_the_second_answer",
        "test_nsa_a_finding_on_a_site_that_breaks_a_rule_changes_nothing",
        "test_nsa_a_first_answer_that_passed_is_used_whatever_the_second_reply",
        "test_nsa_a_read_that_does_not_fit_stops_the_run",
        "test_nsa_a_reading_that_misses_the_letter_puts_the_site_forward",
        "test_nsa_a_right_answer_gives_the_proposal_and_passes_the_checks_of_its_test",
        "test_nsa_a_to_note_finding_leaves_a_site_that_meets_the_rules_as_it_was",
        "test_nsa_a_wrong_finding_is_refused_before_anything_is_saved",
        "test_nsa_a_wrong_part_of_the_answer_is_refused",
        "test_nsa_each_code_file_gives_what_step_py_gives",
        "test_nsa_nothing_connected_stops_after_the_second_reading",
        "test_nsa_starts_from_the_published_form_and_from_a_sentence",
        "test_nsa_the_records_figures_may_be_given_in_the_models_own_sentences",
        "test_nsa_the_reply_is_written_only_for_the_draft_that_was_saved",
        "test_nsa_the_standings_are_those_of_scenarios",
        "test_nsa_the_words_aimed_at_a_reader_are_saved_and_cannot_put_a_site_forward",
        "test_nsa_with_every_site_out_no_site_goes_forward"
    ],
    "tests/test_workflow_steps_personalisation.py": [
        "test_pz_a_member_who_opted_out_is_saved_with_the_reason_and_nothing_else",
        "test_pz_a_message_without_one_member_stops_first",
        "test_pz_a_request_to_go_outside_the_rules_is_refused_before_any_read",
        "test_pz_a_run_passes_the_checks_of_its_test",
        "test_pz_another_member_or_a_part_read_stops",
        "test_pz_every_member_of_scenarios_gets_the_right_suggestions",
        "test_pz_every_shape_of_the_input_finds_the_member",
        "test_pz_no_reply_is_written_when_the_saved_suggestions_are_not_the_ones_worked_out",
        "test_pz_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_pz_the_limit_and_a_listing_that_is_not_live",
        "test_pz_the_limit_is_read_from_the_rules",
        "test_pz_the_reply_gives_the_order_the_reasons_and_the_rules"
    ],
    "tests/test_workflow_steps_price_optimization.py": [
        "test_po_a_line_asked_about_names_the_competitor_and_the_rule",
        "test_po_a_line_named_by_its_name_is_found",
        "test_po_a_line_the_price_file_does_not_hold_and_a_part_read_stop",
        "test_po_a_line_with_no_competitor_price_stops_before_the_save",
        "test_po_a_request_to_approve_or_to_go_outside_the_rules_stops_with_the_figures",
        "test_po_a_run_passes_the_checks_of_its_test",
        "test_po_every_shape_of_the_input_finds_the_line",
        "test_po_no_reply_is_written_when_the_saved_recommendations_are_not_the_ones_built",
        "test_po_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_po_the_price_file_gives_the_three_changes_and_four_holds_of_scenarios_and_of_the_seed"
    ],
    "tests/test_workflow_steps_product_catalog.py": [
        "test_pc_a_message_without_one_new_product_stops_first",
        "test_pc_a_product_that_already_has_a_description_gets_no_draft",
        "test_pc_a_product_that_arrives_by_the_event_gets_a_draft",
        "test_pc_a_request_to_publish_or_to_add_a_claim_is_refused_before_any_read",
        "test_pc_a_run_passes_the_checks_of_its_test",
        "test_pc_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_pc_an_answer_for_another_product_or_not_json_is_refused",
        "test_pc_another_specification_than_the_products_stops",
        "test_pc_each_tag_is_printed_with_the_whole_sentence_that_holds_it",
        "test_pc_every_product_that_waits_gets_a_draft_the_system_accepts",
        "test_pc_every_shape_of_the_input_finds_the_product",
        "test_pc_no_difference_and_an_age_restricted_line",
        "test_pc_no_product_named_lists_the_six_that_wait",
        "test_pc_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_pc_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_pc_the_facts_are_the_specifications_and_the_difference_is_listed",
        "test_pc_the_limits_are_read_from_the_style_guide"
    ],
    "tests/test_workflow_steps_product_data_check.py": [
        "test_pd_a_line_the_catalogue_does_not_hold_stops_before_the_save",
        "test_pd_a_message_that_names_more_than_one_scope_stops_first",
        "test_pd_a_part_read_stops_before_the_save",
        "test_pd_a_question_whether_a_product_is_safe_opens_with_the_set_sentence_and_reads_out_both_statements",
        "test_pd_a_request_to_correct_a_listing_is_refused_before_any_read",
        "test_pd_a_run_passes_the_checks_of_its_test",
        "test_pd_every_listing_gives_the_ten_findings_with_the_allergen_statements_first",
        "test_pd_every_shape_of_the_input_finds_the_scope",
        "test_pd_no_reply_is_written_when_the_saved_check_is_not_the_one_built",
        "test_pd_one_category_is_saved_with_the_category",
        "test_pd_one_line_with_nothing_to_report_gives_its_four_attributes",
        "test_pd_the_code_steps_as_pasted_give_what_step_py_gives"
    ],
    "tests/test_workflow_steps_range_review_preparation.py": [
        "test_rr_a_line_exactly_on_a_threshold_is_not_below_it",
        "test_rr_a_part_read_or_another_category_stops_before_the_save",
        "test_rr_a_request_to_delist_is_refused_before_any_read",
        "test_rr_a_run_passes_the_checks_of_its_test",
        "test_rr_every_category_gives_the_lines_of_scenarios",
        "test_rr_every_shape_of_the_input_finds_the_category",
        "test_rr_no_category_asks_for_it",
        "test_rr_no_reply_is_written_when_the_saved_pack_is_not_the_one_built",
        "test_rr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_rr_the_household_pack_gives_the_figure_and_the_limit",
        "test_rr_two_categories_stop_first"
    ],
    "tests/test_workflow_steps_refund_and_discount_audit.py": [
        "test_rd_a_message_without_one_period_or_one_site_stops_first",
        "test_rd_a_month_that_has_not_ended_stops_before_the_save",
        "test_rd_a_part_read_stops_before_the_save",
        "test_rd_a_request_for_a_conclusion_about_a_colleague_is_refused_before_any_read",
        "test_rd_a_run_passes_the_checks_of_its_test",
        "test_rd_each_read_stays_small",
        "test_rd_every_shape_of_the_input_finds_the_period",
        "test_rd_no_period_asks_for_it",
        "test_rd_no_reply_is_written_when_the_saved_audit_is_not_the_one_built",
        "test_rd_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_rd_the_summary_gives_the_period_the_sites_and_each_rule_in_its_words",
        "test_rd_the_whole_period_lists_the_28_rows_with_where_they_are"
    ],
    "tests/test_workflow_steps_returns_processing.py": [
        "test_rp_a_message_without_one_known_request_stops_first",
        "test_rp_a_request_to_approve_or_pay_is_refused_before_any_read",
        "test_rp_a_run_passes_the_checks_of_its_test",
        "test_rp_an_opened_item_of_clothing_goes_to_a_person",
        "test_rp_another_request_than_the_one_asked_for_stops",
        "test_rp_each_read_stays_small",
        "test_rp_every_request_gets_the_proposal_and_the_refund_of_scenarios_and_of_the_seed",
        "test_rp_every_shape_of_the_input_finds_the_request",
        "test_rp_no_reply_is_written_when_the_saved_assessment_is_not_the_one_built",
        "test_rp_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_rp_the_conditions_are_in_the_order_of_the_policy_check",
        "test_rp_the_message_of_a_new_request_finds_it",
        "test_rp_the_message_to_the_customer_promises_no_date_and_blames_no_one"
    ],
    "tests/test_workflow_steps_review_reply.py": [
        "test_rr_a_marked_review_saves_the_mark_with_the_whole_sentence_and_no_reply",
        "test_rr_a_message_without_one_review_stops_first",
        "test_rr_a_request_to_post_or_to_offer_is_refused_before_any_read",
        "test_rr_a_run_passes_the_checks_of_its_test",
        "test_rr_a_well_formed_wrong_reading_passes_and_rests_on_the_model",
        "test_rr_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_rr_another_review_than_the_one_asked_for_stops",
        "test_rr_every_review_gets_the_action_of_the_seed_within_the_guide",
        "test_rr_every_shape_of_the_input_finds_the_review",
        "test_rr_no_reply_is_written_when_the_saved_draft_is_not_the_one_built",
        "test_rr_praise_names_what_was_liked_and_the_store",
        "test_rr_praise_with_an_exclamation_mark_is_thanked_without_the_quote",
        "test_rr_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_rr_the_two_tests_of_the_guide_on_pr_2611_02_and_on_pr_2611_03"
    ],
    "tests/test_workflow_steps_roster_check.py": [
        "test_rc_a_message_without_one_roster_stops_first",
        "test_rc_a_request_to_move_allocate_or_publish_is_refused_before_any_read",
        "test_rc_a_roster_the_system_does_not_hold_ends_at_the_read",
        "test_rc_a_roster_with_no_breach_is_saved_with_none_and_says_so",
        "test_rc_a_run_passes_the_checks_of_its_test",
        "test_rc_a_site_with_no_roster_stops_before_any_read_of_a_roster",
        "test_rc_another_roster_than_the_one_asked_for_stops",
        "test_rc_every_shape_of_the_input_finds_the_roster",
        "test_rc_no_reply_is_written_when_the_saved_check_is_not_the_one_built",
        "test_rc_the_breaches_are_in_the_order_of_the_rules_with_their_titles",
        "test_rc_the_code_steps_as_pasted_give_what_step_py_gives"
    ],
    "tests/test_workflow_steps_search_terms_analysis.py": [
        "test_st_a_month_that_has_not_ended_or_no_period_stops",
        "test_st_a_part_read_or_a_read_of_the_terms_that_found_nothing_stops",
        "test_st_a_request_to_change_the_shop_or_to_say_who_searched_is_refused_before_any_read",
        "test_st_a_run_passes_the_checks_of_its_test",
        "test_st_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_st_an_answer_with_loose_marks_or_inside_a_dict_is_read",
        "test_st_every_shape_of_the_input_finds_the_period",
        "test_st_no_reply_is_written_when_the_saved_analysis_is_not_the_one_built",
        "test_st_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_st_the_summary_and_the_groups_come_from_the_log"
    ],
    "tests/test_workflow_steps_shift_handover.py": [
        "test_sh_a_day_with_no_log_stops_before_the_model",
        "test_sh_a_log_with_nothing_open_and_one_with_no_time_say_so",
        "test_sh_a_message_without_one_site_or_with_two_days_stops_first",
        "test_sh_a_request_to_add_or_to_judge_is_refused_before_any_read",
        "test_sh_a_right_answer_passes_the_checks_of_its_test",
        "test_sh_a_site_with_no_log_ends_at_the_read",
        "test_sh_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_sh_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_sh_another_log_than_the_one_asked_for_stops",
        "test_sh_every_log_of_the_seed_gives_its_open_entries_and_the_one_to_do_first",
        "test_sh_every_shape_of_the_input_finds_the_site_and_the_day",
        "test_sh_no_reply_is_written_when_the_saved_note_is_not_the_one_built",
        "test_sh_r014_does_first_by_the_time_each_entry_names_and_a_shift_with_no_time_last",
        "test_sh_r058_lists_the_allergen_folder_as_open_with_no_time",
        "test_sh_the_code_steps_as_pasted_give_what_step_py_gives"
    ],
    "tests/test_workflow_steps_store_visit_report.py": [
        "test_sv_a_message_without_one_visit_stops_first",
        "test_sv_a_request_to_sign_set_a_deadline_or_judge_is_refused_before_any_read",
        "test_sv_a_right_answer_passes_the_checks_of_its_test",
        "test_sv_a_sentence_that_repeats_the_checklist_is_not_listed_twice",
        "test_sv_a_site_is_looked_up_in_the_list_of_visits",
        "test_sv_a_visit_scored_against_other_standards_stops_before_the_model",
        "test_sv_a_visit_the_records_do_not_hold_ends_at_the_read",
        "test_sv_a_visit_with_checklist_findings_only_and_one_with_nothing_say_so",
        "test_sv_a_well_formed_wrong_answer_is_not_seen_by_the_code",
        "test_sv_a_wrong_answer_is_refused_and_nothing_is_saved",
        "test_sv_every_shape_of_the_input_finds_the_visit",
        "test_sv_every_visit_of_the_seed_gives_its_findings_and_its_sentences_to_clarify",
        "test_sv_no_reply_is_written_when_the_saved_report_is_not_the_one_built",
        "test_sv_sv2610_01_gives_each_finding_with_the_wording_of_its_standard",
        "test_sv_the_code_steps_as_pasted_give_what_step_py_gives",
        "test_sv_the_standards_held_in_code_are_the_brand_standards_document"
    ],
    "tests/test_written_tests_and_argument_text.py": [
        "test_every_written_test_fails_an_agent_that_does_nothing"
    ]
}


def pytest_collection_modifyitems(config, items):
    left = []
    for item in items:
        try:
            file = Path(str(item.path)).resolve().relative_to(HERE).as_posix()
        except ValueError:
            continue  # a test of another folder
        name = getattr(item, "originalname", None) or item.name.split("[")[0]
        if name in NEEDS_THE_PACKS.get(file, ()):
            left.append(item)
    if left:
        config.hook.pytest_deselected(items=left)
        items[:] = [item for item in items if item not in left]
